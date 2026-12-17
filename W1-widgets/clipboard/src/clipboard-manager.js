// ==========================================
// SMART CLIPBOARD MANAGER - MERGED MODULES
// ==========================================
// All functionality consolidated into single file
// Includes: Core Clipboard, Snippets, Icon Manager, Emoji Manager,
//          Path Manager, AI Assist, AI Environment, AI Lab,
//          Window Manager, Launcher, TTS Lab

import Sortable from "sortablejs";
import {
  expectedFrameOrigin,
  validateMessageEvent,
} from "../../shared/smart-frame-messaging.js";
import { WidgetsSharedLibrary } from "./clipboard-shared-library.js";
import {
  canvasToBlob,
  clampImageSelection,
  compositeImageSelection,
  createAlphaMaskCanvas,
  normalizeImageSelection,
  pointerToImagePoint,
  selectionFromPoints,
} from "../../shared/smart-image-edit.js";

// ==========================================
// GLOBAL STATE AND CONFIGURATION
// ==========================================

// State
let clips = [];
window.currentImageData = null;
window.currentImageType = null;

// Configuration
const copySuccessFlashDuration = 1000;

// ==========================================
// DOM ELEMENTS COLLECTION
// ==========================================

// Core Clipboard Elements
const clipboardInput = document.getElementById("clipboardInput");
const addToClipboardBtn = document.getElementById("addToClipboard");
const clipsList = document.getElementById("clipsList");
const clipsCount = document.getElementById("clipsCount");
const searchInput = document.getElementById("searchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const textTypeBtn = document.getElementById("textTypeBtn");
const imageTypeBtn = document.getElementById("imageTypeBtn");
const textInputContainer = document.getElementById("textInputContainer");
const imageInputContainer = document.getElementById("imageInputContainer");
const imageDropzone = document.getElementById("imageDropzone");
const imageInput = document.getElementById("imageInput");
const imagePreview = document.getElementById("imagePreview");
const previewImg = document.getElementById("previewImg");
const clearImageBtn = document.getElementById("clearImageBtn");
const toggleThemeBtn = document.getElementById("toggleTheme");
const clearAllBtn = document.getElementById("clearAll");
const exportClipsBtn = document.getElementById("exportClips");
const exportModal = document.getElementById("exportModal");
const closeModal = document.querySelector("#exportModal .close-modal");
const exportTextTxt = document.getElementById("exportTextTxt");
const exportTextJson = document.getElementById("exportTextJson");
const exportImagesIndividual = document.getElementById(
  "exportImagesIndividual",
);
const tabBtns = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");
const aiAssistBtn = document.getElementById("aiAssistBtn");

// Library Elements
const textSnippetsContainer = document.getElementById("textSnippets");
const addSnippetBtn = document.getElementById("addSnippetBtn");
const emojiLibraryContainer = document.getElementById("emojiLibrary");
const iconLibraryContainer = document.getElementById("iconLibrary");

// ==========================================
// COLLAPSIBLE SECTIONS & VIEW TOGGLES
// ==========================================

// Toggle section collapse - globally accessible for onclick handlers
window.toggleSectionCollapse = function (sectionId) {
  const section = document.getElementById(sectionId);
  if (!section) return;

  const btn = section.querySelector(".section-collapse-btn");
  const isCollapsed = section.classList.toggle("collapsed");

  if (btn) {
    btn.classList.toggle("collapsed", isCollapsed);
  }

  // Save collapsed state to localStorage
  const collapsedSections = JSON.parse(
    localStorage.getItem("collapsedLibrarySections") || "{}",
  );
  collapsedSections[sectionId] = isCollapsed;
  localStorage.setItem(
    "collapsedLibrarySections",
    JSON.stringify(collapsedSections),
  );

  // Adjust other sections' height responsively
  adjustSectionHeights();
};

// Toggle TSS Lab section collapse (Translation, Text Processing)
window.toggleTssSectionCollapse = function (sectionId) {
  const section = document.getElementById(sectionId);
  if (!section) return;

  const btn = section.querySelector(".tss-section-collapse-btn");
  const isCollapsed = section.classList.toggle("collapsed");

  if (btn) {
    btn.classList.toggle("collapsed", isCollapsed);
  }

  // Save collapsed state to localStorage
  const collapsedTssSections = JSON.parse(
    localStorage.getItem("collapsedTssSections") || "{}",
  );
  collapsedTssSections[sectionId] = isCollapsed;
  localStorage.setItem(
    "collapsedTssSections",
    JSON.stringify(collapsedTssSections),
  );
};

// Toggle AI Lab section collapse (Text, Translation, Image, Video)
window.toggleAiLabSectionCollapse = function (sectionId) {
  const section = document.getElementById(sectionId);
  if (!section) return;

  const btn = section.querySelector(".ai-lab-section-collapse-btn");
  const isCollapsed = section.classList.toggle("collapsed");

  if (btn) {
    btn.classList.toggle("collapsed", isCollapsed);
  }

  // Save collapsed state to localStorage
  const collapsedAiSections = JSON.parse(
    localStorage.getItem("collapsedAiLabSections") || "{}",
  );
  collapsedAiSections[sectionId] = isCollapsed;
  localStorage.setItem(
    "collapsedAiLabSections",
    JSON.stringify(collapsedAiSections),
  );
};

// Restore TSS section collapsed state on load
function restoreTssCollapsedSections() {
  const collapsedTssSections = JSON.parse(
    localStorage.getItem("collapsedTssSections") || "{}",
  );

  // Both sections start collapsed by default (set in HTML class)
  // Only restore if user has explicitly expanded them before
  [
    "translationSection",
    "textProcessingSection",
    "voiceRecordingSection",
  ].forEach((sectionId) => {
    const section = document.getElementById(sectionId);
    if (!section) return;

    const btn = section.querySelector(".tss-section-collapse-btn");
    const savedState = collapsedTssSections[sectionId];

    // If user explicitly expanded it before, restore that state
    if (savedState === false) {
      section.classList.remove("collapsed");
      if (btn) btn.classList.remove("collapsed");
    }
  });
}

// Restore AI Lab section collapsed state on load
function restoreAiLabCollapsedSections() {
  const collapsedAiSections = JSON.parse(
    localStorage.getItem("collapsedAiLabSections") || "{}",
  );

  // Restore the remaining AI Lab sections.
  ["aiTextSection", "aiImageSection", "aiVideoSection"].forEach((sectionId) => {
    const section = document.getElementById(sectionId);
    if (!section) return;

    const btn = section.querySelector(".ai-lab-section-collapse-btn");
    const savedState = collapsedAiSections[sectionId];

    // Apply saved state if exists
    if (savedState === true) {
      section.classList.add("collapsed");
      if (btn) btn.classList.add("collapsed");
    } else if (savedState === false) {
      section.classList.remove("collapsed");
      if (btn) btn.classList.remove("collapsed");
    }
  });
}

// Adjust section heights based on collapsed state
function adjustSectionHeights() {
  const collapsedSections = JSON.parse(
    localStorage.getItem("collapsedLibrarySections") || "{}",
  );
  const expandedCount =
    3 - Object.values(collapsedSections).filter((v) => v === true).length;

  // Calculate available height for each expanded section
  if (expandedCount > 0) {
    const baseHeight = 120;
    const expandedHeight =
      expandedCount === 1 ? 280 : expandedCount === 2 ? 180 : baseHeight;

    [
      "snippetSection",
      "emojiSection",
      "vectorIconsSection",
      "assetsSection",
    ].forEach((id) => {
      const section = document.getElementById(id);
      if (section && !section.classList.contains("collapsed")) {
        const grid = section.querySelector(".scrollable-grid");
        if (grid) {
          grid.style.maxHeight = `${expandedHeight}px`;
        }
      }
    });
  }
}

// Restore collapsed state on load
function restoreCollapsedSections() {
  const collapsedSections = JSON.parse(
    localStorage.getItem("collapsedLibrarySections") || "{}",
  );

  Object.entries(collapsedSections).forEach(([sectionId, isCollapsed]) => {
    if (isCollapsed) {
      const section = document.getElementById(sectionId);
      if (section) {
        section.classList.add("collapsed");
        const btn = section.querySelector(".section-collapse-btn");
        if (btn) btn.classList.add("collapsed");
      }
    }
  });

  adjustSectionHeights();
}

// Snippet view mode toggle
function initSnippetViewToggle() {
  const snippetSection = document.getElementById("snippetSection");
  if (!snippetSection) return;

  const viewBtns = snippetSection.querySelectorAll(".snippet-view-btn");

  viewBtns.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation(); // Prevent collapse toggle

      // Remove active from all
      viewBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const view = btn.dataset.view;

      // Remove all view classes
      snippetSection.classList.remove("single-line-mode", "default-mode");

      // Add selected view class
      if (view === "single-line") {
        snippetSection.classList.add("single-line-mode");
      }

      // Save preference and re-render snippets with new preview lengths
      localStorage.setItem("snippetViewMode", view);
      const snippets = getStoredSnippets();
      renderSnippets(snippets);
    });
  });

  // Restore saved view mode (but don't click - just set class)
  const savedView = localStorage.getItem("snippetViewMode") || "default";
  const savedBtn = snippetSection.querySelector(
    `.snippet-view-btn[data-view="${savedView}"]`,
  );
  if (savedBtn) {
    viewBtns.forEach((b) => b.classList.remove("active"));
    savedBtn.classList.add("active");
    if (savedView === "single-line") {
      snippetSection.classList.add("single-line-mode");
    }
  }
}

// Emoji tag filter (All / AI-generated)
function initEmojiTagFilter() {
  const emojiSection = document.getElementById("emojiSection");
  if (!emojiSection) return;

  const tagBtns = emojiSection.querySelectorAll(".emoji-tag-btn");

  tagBtns.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation(); // Prevent collapse toggle

      // Remove active from all
      tagBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const tag = btn.dataset.tag;
      filterEmojisByTag(tag);
    });
  });
}

// Filter emojis by tag (all or ai-generated)
function filterEmojisByTag(tag) {
  const emojiItems = document.querySelectorAll("#emojiLibrary .library-item");

  emojiItems.forEach((item) => {
    if (tag === "all") {
      item.style.display = "";
    } else if (tag === "ai") {
      const isAI = item.dataset.aiGenerated === "true";
      item.style.display = isAI ? "" : "none";
    }
  });
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

// Toast notification system
function showToast(message, type = "info") {
  let toast = document.getElementById("clipboardToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "clipboardToast";
    toast.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%) translateY(100px);
            background: linear-gradient(135deg, #1a1a2e 0%, #232946 100%);
            border: 1px solid #3b82f6;
            border-radius: 8px;
            padding: 10px 20px;
            color: #e0e0e0;
            font-size: 0.9em;
            z-index: 10000;
            opacity: 0;
            transition: all 0.3s ease;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
            max-width: 90%;
            text-align: center;
        `;
    document.body.appendChild(toast);
  }

  // Clear previous timeout
  if (window.toastTimeout) clearTimeout(window.toastTimeout);

  // Set border color based on type
  const borderColors = {
    success: "#22c55e",
    error: "#ef4444",
    warning: "#f59e0b",
    info: "#3b82f6",
  };
  toast.style.borderColor = borderColors[type] || borderColors.info;

  // Set content
  const prefix =
    type === "success"
      ? "✅"
      : type === "error"
        ? "❌"
        : type === "warning"
          ? "⚠️"
          : "ℹ️";
  toast.textContent = `${prefix} ${message}`;

  // Show with animation
  requestAnimationFrame(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";
  });

  // Hide after 2.5 seconds
  window.toastTimeout = setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(-50%) translateY(100px)";
  }, 2500);
}

function escapeHtml(unsafe) {
  if (typeof unsafe !== "string") return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function downloadBlob(blobOrDataUrl, filename) {
  let url;
  if (blobOrDataUrl instanceof Blob) {
    url = URL.createObjectURL(blobOrDataUrl);
  } else if (
    typeof blobOrDataUrl === "string" &&
    blobOrDataUrl.startsWith("data:")
  ) {
    url = blobOrDataUrl;
  } else {
    console.error("Invalid data provided for download:", blobOrDataUrl);
    return;
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (blobOrDataUrl instanceof Blob) {
    URL.revokeObjectURL(url);
  }
}

// Media type detection for images and videos
const MEDIA_TYPES = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "bmp"],
  video: ["mp4", "webm", "ogg", "mov", "m4v"],
};

function isValidImageUrl(url) {
  return isValidMediaUrl(url, "image");
}

function isValidVideoUrl(url) {
  return isValidMediaUrl(url, "video");
}

function isValidMediaUrl(url, type = "image") {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname.toLowerCase();
    const extensions =
      type === "all"
        ? [...MEDIA_TYPES.image, ...MEDIA_TYPES.video]
        : MEDIA_TYPES[type] || MEDIA_TYPES.image;
    const regex = new RegExp(`\\.(${extensions.join("|")})(\\?|$)`, "i");
    return regex.test(pathname);
  } catch {
    return false;
  }
}

function getMediaType(url) {
  if (isValidMediaUrl(url, "video")) return "video";
  if (isValidMediaUrl(url, "image")) return "image";
  return null;
}

// ==========================================
// PATH MANAGER MODULE
// ==========================================

const DEFAULT_PATHS = {
  text: "clipboard/assets/txt/",
  emoji: "clipboard/assets/emoji/",
  icon: "clipboard/assets/images/",
};

// Library metadata cache
let libraryMetadataCache = null;
let libraryMetadataLoaded = false;

// Load library metadata from JSON file
async function loadLibraryMetadata() {
  if (libraryMetadataLoaded) return libraryMetadataCache;

  const metadataPaths = [
    "assets/library-metadata.json",
    "./assets/library-metadata.json",
    "/widgets/assets/library-metadata.json",
  ];

  for (const path of metadataPaths) {
    try {
      const response = await fetch(path);
      if (response.ok) {
        libraryMetadataCache = await response.json();
        libraryMetadataLoaded = true;
        console.log("📚 Library metadata loaded from:", path);
        return libraryMetadataCache;
      }
    } catch (e) {
      // Try next path
    }
  }

  console.log("📚 No library metadata found, using defaults");
  libraryMetadataLoaded = true;
  return null;
}

// Load Cloudinary assets from JSON file
async function loadCloudinaryAssets() {
  const assetPaths = [
    "cloudinary-assets.json",
    "./cloudinary-assets.json",
    "/widgets/cloudinary-assets.json",
  ];

  for (const path of assetPaths) {
    try {
      const response = await fetch(path);
      if (response.ok) {
        const data = await response.json();
        // Transform to expected format (resource_type, secure_url, public_id)
        window.cloudinaryAssets = (data.assets || []).map((asset) => ({
          resource_type: asset.type || "image",
          secure_url: asset.url,
          public_id: asset.publicId || asset.id,
          format: asset.format,
          width: asset.width,
          height: asset.height,
          tags: asset.tags || [],
          description: asset.description,
        }));
        console.log(
          `☁️ Cloudinary assets loaded: ${window.cloudinaryAssets.length} assets from ${path}`,
        );
        return window.cloudinaryAssets;
      }
    } catch (e) {
      // Try next path
    }
  }

  console.log("☁️ No Cloudinary assets file found");
  window.cloudinaryAssets = [];
  return [];
}

// Get assets from library metadata
function getAssetsFromMetadata(category) {
  if (!libraryMetadataCache || !libraryMetadataCache.categories) return [];

  const categoryData = libraryMetadataCache.categories[category];
  if (!categoryData || !categoryData.files) return [];

  const basePath = libraryMetadataCache.basePath || "assets/";
  const categoryPath = categoryData.path || `${category}/`;

  return categoryData.files.map((file, index) => ({
    id: `library-${category}-${index}`,
    name: file.name,
    dataUrl: `${basePath}${categoryPath}${file.name}`,
    type: file.type,
    tags: file.tags || [],
    size: file.size,
    fromLibrary: true,
  }));
}

function getStoredPath(type) {
  const stored = localStorage.getItem(`folder-path-${type}`);
  return stored || DEFAULT_PATHS[type] || "/";
}

function setStoredPath(type, path) {
  localStorage.setItem(`folder-path-${type}`, path);
  updatePathDisplay(type);
}

function updatePathDisplay(type) {
  const pathDisplay = document.getElementById(`${type}PathDisplay`);
  if (pathDisplay) {
    pathDisplay.textContent = `Path: ${getStoredPath(type)}`;
  }
}

function setupPathModal() {
  const pathModal = document.getElementById("pathModal");
  const pathInput = document.getElementById("pathInput");
  const pathTypeInput = document.getElementById("pathTypeInput");
  const savePathBtn = document.getElementById("savePathBtn");
  const cancelPathBtn = document.getElementById("cancelPathBtn");
  const closePathModalBtn = pathModal?.querySelector(".path-close-modal");

  // Setup path setting buttons
  document.querySelectorAll(".set-path-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const type = btn.dataset.type;
      if (type && pathModal && pathInput && pathTypeInput) {
        pathTypeInput.value = type;
        pathInput.value = getStoredPath(type);
        pathModal.style.display = "block";
        pathInput.focus();
      }
    });
  });

  savePathBtn?.addEventListener("click", () => {
    const type = pathTypeInput?.value;
    const path = pathInput?.value.trim();

    if (type && path) {
      setStoredPath(type, path);
      pathModal.style.display = "none";
    }
  });

  cancelPathBtn?.addEventListener("click", () => {
    if (pathModal) pathModal.style.display = "none";
  });

  closePathModalBtn?.addEventListener("click", () => {
    if (pathModal) pathModal.style.display = "none";
  });

  pathModal?.addEventListener("click", (e) => {
    if (e.target === pathModal) {
      pathModal.style.display = "none";
    }
  });
}

// ==========================================
// SNIPPETS MANAGER MODULE (with Folders)
// ==========================================

// Snippet folder state
let currentSnippetFolder = "all";
let customSnippetFolders = [];
let draggingSnippetId = null;

// Default folders
const DEFAULT_SNIPPET_FOLDERS = ["general", "code", "templates"];

const DEFAULT_TEXT_SNIPPETS = [
  {
    id: "snippet-1",
    content: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    folder: "general",
  },
  {
    id: "snippet-2",
    content:
      "Thank you for your email. I'll get back to you as soon as possible.",
    folder: "templates",
  },
  {
    id: "snippet-3",
    content: "Please let me know if you need any clarification.",
    folder: "templates",
  },
  {
    id: "snippet-4",
    content: "Best regards,\nYour Name",
    folder: "templates",
  },
  {
    id: "snippet-5",
    content: "function example() {\n  console.log('Hello World');\n}",
    folder: "code",
  },
];

function getStoredSnippets() {
  const stored = localStorage.getItem("custom-text-snippets");
  return stored ? JSON.parse(stored) : DEFAULT_TEXT_SNIPPETS;
}

function saveSnippets(snippets) {
  localStorage.setItem("custom-text-snippets", JSON.stringify(snippets));
  window.dispatchEvent(
    new CustomEvent("smart-text-snippets:change", {
      detail: { kind: "snippets" },
    }),
  );
}

function getStoredFolders() {
  const stored = localStorage.getItem("custom-snippet-folders");
  return stored ? JSON.parse(stored) : [];
}

function saveFolders(folders) {
  localStorage.setItem("custom-snippet-folders", JSON.stringify(folders));
  window.dispatchEvent(
    new CustomEvent("smart-text-snippets:change", {
      detail: { kind: "folders" },
    }),
  );
}

function loadTextSnippets() {
  let snippets = getStoredSnippets();
  customSnippetFolders = getStoredFolders();
  renderCustomFolderTabs();
  renderSnippets(snippets);
  setupSnippetFolderTabs();
}

function renderCustomFolderTabs() {
  const tabContainer = document.getElementById("snippetFolderTabs");
  if (!tabContainer) return;

  // Remove existing custom folder tabs
  tabContainer.querySelectorAll(".custom-folder").forEach((el) => el.remove());

  // Add custom folders before the enigma trigger
  const enigmaTrigger = tabContainer.querySelector(".enigma-trigger");

  customSnippetFolders.forEach((folder) => {
    const btn = document.createElement("button");
    btn.className = "snippet-folder-btn custom-folder";
    btn.dataset.folder = folder.id;
    btn.title = folder.name;
    btn.style.cssText =
      "padding: 2px 8px; font-size: 11px; border: 1px dashed var(--border-color); background: transparent; cursor: pointer; border-radius: 4px; color: var(--text-color); opacity: 0.7; display: flex; align-items: center; gap: 3px;";
    btn.innerHTML = `<span>${folder.icon || "📂"}</span> ${folder.name}<span class="remove-folder" data-folder-id="${folder.id}">×</span>`;

    if (enigmaTrigger) {
      tabContainer.insertBefore(btn, enigmaTrigger);
    } else {
      tabContainer.appendChild(btn);
    }
  });
}

function setupSnippetFolderTabs() {
  const tabContainer = document.getElementById("snippetFolderTabs");
  if (!tabContainer) return;

  if (tabContainer.dataset.bound === "1") return;
  tabContainer.dataset.bound = "1";

  // Folder tab clicks
  tabContainer.addEventListener("click", (e) => {
    const btn = e.target.closest(".snippet-folder-btn");
    const removeBtn = e.target.closest(".remove-folder");

    if (removeBtn) {
      e.stopPropagation();
      removeCustomFolder(removeBtn.dataset.folderId);
      return;
    }

    if (btn) {
      tabContainer.querySelectorAll(".snippet-folder-btn").forEach((b) => {
        b.classList.remove("active");
        b.style.background = "transparent";
        b.style.opacity = "0.7";
      });
      btn.classList.add("active");
      btn.style.background = "var(--primary-color)";
      btn.style.opacity = "1";

      currentSnippetFolder = btn.dataset.folder;
      const snippets = getStoredSnippets();
      renderSnippets(snippets);
    }
  });

  // Drag snippets onto folder tabs to move quickly.
  tabContainer.addEventListener("dragover", (e) => {
    const btn = e.target.closest(".snippet-folder-btn");
    if (!btn) return;
    if (!draggingSnippetId) return;
    if (btn.dataset.folder === "all") return;
    e.preventDefault();
    btn.classList.add("drag-over");
  });

  tabContainer.addEventListener("dragleave", (e) => {
    const btn = e.target.closest(".snippet-folder-btn");
    if (!btn) return;
    btn.classList.remove("drag-over");
  });

  tabContainer.addEventListener("drop", (e) => {
    const btn = e.target.closest(".snippet-folder-btn");
    if (!btn) return;
    btn.classList.remove("drag-over");
    const targetFolder = btn.dataset.folder;
    const droppedSnippetId =
      e.dataTransfer?.getData("text/x-smart-snippet-id") || draggingSnippetId;
    if (!droppedSnippetId || !targetFolder || targetFolder === "all") return;
    e.preventDefault();
    moveSnippetToSpecificFolder(droppedSnippetId, targetFolder, {
      showSuccessToast: true,
    });
  });

  tabContainer.addEventListener("dragend", () => {
    tabContainer
      .querySelectorAll(".snippet-folder-btn.drag-over")
      .forEach((btn) => btn.classList.remove("drag-over"));
  });

  // Add folder button
  document
    .getElementById("addSnippetFolderBtn")
    ?.addEventListener("click", addCustomFolder);
}

function addCustomFolder() {
  const name = prompt("Enter folder name:");
  if (!name || !name.trim()) return;

  const icon = prompt("Choose an icon (emoji):", "📂") || "📂";

  const newFolder = {
    id: `folder-${Date.now()}`,
    name: name.trim(),
    icon: icon,
  };

  customSnippetFolders.push(newFolder);
  saveFolders(customSnippetFolders);
  renderCustomFolderTabs();
  setupSnippetFolderTabs();
  showToast(`Folder "${name}" created!`, "success");
}

function removeCustomFolder(folderId) {
  if (!confirm("Delete this folder? Snippets will be moved to General."))
    return;

  // Move snippets to general
  let snippets = getStoredSnippets();
  snippets = snippets.map((s) => {
    if (s.folder === folderId) {
      return { ...s, folder: "general" };
    }
    return s;
  });
  saveSnippets(snippets);

  // Remove folder
  customSnippetFolders = customSnippetFolders.filter((f) => f.id !== folderId);
  saveFolders(customSnippetFolders);

  renderCustomFolderTabs();

  // Reset to all if we were on deleted folder
  if (currentSnippetFolder === folderId) {
    currentSnippetFolder = "all";
    const allBtn = document.querySelector(
      '.snippet-folder-btn[data-folder="all"]',
    );
    if (allBtn) {
      allBtn.classList.add("active");
      allBtn.style.background = "var(--primary-color)";
      allBtn.style.opacity = "1";
    }
  }

  renderSnippets(snippets);
  showToast("Folder deleted", "info");
}

// Enigma encryption state
let enigmaIsDecrypted = false;
let enigmaDecryptTimer = null;
let enigmaCountdownInterval = null;
let enigmaCountdownSeconds = 0;
const ENIGMA_DECRYPT_DURATION = 30000; // 30 seconds

// Update countdown display on Enigma item
function updateEnigmaCountdown() {
  const enigmaItem = document.getElementById("enigmaFakeSnippet");
  if (enigmaItem && enigmaIsDecrypted) {
    const preview = enigmaItem.querySelector(
      ".library-preview span:last-child",
    );
    if (preview) {
      preview.textContent = `${enigmaCountdownSeconds}s`;
    }
  }
}

function renderSnippets(snippets) {
  if (!textSnippetsContainer) return;
  textSnippetsContainer.innerHTML = "";

  // Add Enigma item only in General tab (encrypted folder)
  if (currentSnippetFolder === "general") {
    const enigmaItem = createEnigmaFakeItem();
    textSnippetsContainer.appendChild(enigmaItem);
  }

  // Virtual "IceOff" tab — ships with read-only tiles that open
  // canned assets inside Smart Iceoff (chapter handbook + a default
  // SmartProj scaffold). Not persisted to localStorage.
  if (currentSnippetFolder === "iceoff") {
    renderIceoffVirtualSnippets();
    return;
  }

  // Filter by current folder
  let filteredSnippets = snippets;
  if (currentSnippetFolder !== "all") {
    filteredSnippets = snippets.filter(
      (s) => s.folder === currentSnippetFolder,
    );
  }

  if (filteredSnippets.length === 0 && currentSnippetFolder !== "all") {
    const emptyMsg = document.createElement("div");
    emptyMsg.style.cssText =
      "grid-column: 1/-1; text-align: center; padding: 15px; color: var(--text-muted); font-size: 11px;";
    emptyMsg.innerHTML = `No snippets in this folder.<br>Add one or drag snippets here.`;
    textSnippetsContainer.appendChild(emptyMsg);
    return;
  }

  filteredSnippets.forEach((snippet) => {
    const snippetElement = createSnippetElement(snippet);
    textSnippetsContainer.appendChild(snippetElement);
  });
}

/* ────────────────────────────────────────────────────────────────────
   Virtual "IceOff" tab — canned tiles that boot Smart Iceoff onto a
   specific chapter file or a fresh default SmartProj. Clicking the
   animated snowflake on a tile writes a pending-insert payload with
   `mode:"chapter"` or `mode:"smartproj"` (vs the existing
   `"clipboard-tab"`) and opens IceOff through the shared app router.
──────────────────────────────────────────────────────────────────── */
const ICEOFF_VIRTUAL_TILES = [
  {
    id: "iceoff-overview",
    icon: "📖",
    color: "#06b6d4",
    label: "Overview",
    href: "assets/docs/iceoff/01-overview.html",
    mode: "chapter",
  },
  {
    id: "iceoff-document",
    icon: "📝",
    color: "#2563eb",
    label: "Document",
    href: "assets/docs/iceoff/02-document-guide.html",
    mode: "chapter",
  },
  {
    id: "iceoff-spreadsheet",
    icon: "📊",
    color: "#10b981",
    label: "Spreadsheet",
    href: "assets/docs/iceoff/03-spreadsheet-guide.html",
    mode: "chapter",
  },
  {
    id: "iceoff-media",
    icon: "🎬",
    color: "#f59e0b",
    label: "Media",
    href: "assets/docs/iceoff/04-media-frames.html",
    mode: "chapter",
  },
  {
    id: "iceoff-management",
    icon: "🗂",
    color: "#8b5cf6",
    label: "Management",
    href: "assets/docs/iceoff/05-management.html",
    mode: "chapter",
  },
  {
    id: "iceoff-integrations",
    icon: "🔌",
    color: "#ec4899",
    label: "Integrations",
    href: "assets/docs/iceoff/06-integrations.html",
    mode: "chapter",
  },
  {
    id: "iceoff-default-smartproj",
    icon: "❄️",
    color: "#7dd3fc",
    label: "Default SmartProj",
    fileName: "default.smartproj",
    mode: "smartproj",
  },
];

// Extension→accent map: the iceoff tile flake uses this colour for its
// gradient + the filename pill tint. Falls back to the tile.color.
const ICEOFF_EXT_COLOR = {
  html: "#f97316", // document-like
  smartproj: "#7dd3fc", // frosty cyan for the project scaffold
  md: "#a855f7",
  txt: "#94a3b8",
  json: "#eab308",
  doc: "#2563eb",
  docx: "#2563eb",
  xls: "#10b981",
  xlsx: "#10b981",
  csv: "#10b981",
  pdf: "#dc2626",
};

// Per-extension document-type SVG glyph. Each entry returns a single
// path `d` rendered at 16×16 (viewBox 0 0 24 24), stroked in the
// extension accent colour. Falls back to a generic "page" silhouette
// so unknown extensions still get an icon (keeps the row symmetrical).
// Glyph language is kept minimal — fits a 16×16 tab cell without going
// muddy at small sizes.
const ICEOFF_EXT_GLYPH = {
  html: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M9 14l-2 2 2 2 M15 14l2 2-2 2",
  md: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M7 17v-4l2 2 2-2v4 M14 13v4 M14 17l2-2 2 2",
  smartproj: "M12 2l9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 17l9 5 9-5",
  doc: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13h8 M8 17h8 M8 9h2",
  docx: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13h8 M8 17h8 M8 9h2",
  pdf: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M9 13h2a1 1 0 0 1 0 2H9v3 M14 18v-5h1a2 2 0 0 1 0 4z",
  xls: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13l4 5 M12 13l-4 5",
  xlsx: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13l4 5 M12 13l-4 5",
  csv: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13h8 M8 17h8",
  json: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M9 12c-1 1-1 4 0 5 M15 12c1 1 1 4 0 5",
  txt: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13h8 M8 17h5",
};
const ICEOFF_EXT_GLYPH_FALLBACK =
  "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6";

/**
 * Returns an inline SVG string for a doc-type badge. Used by both the
 * IceOff virtual-tile rows AND the regular file-row snippets so the
 * type is recognisable at a glance even before reading the filename.
 */
function iceoffFileTypeSvg(ext, accent, size = 16) {
  const d = ICEOFF_EXT_GLYPH[ext] || ICEOFF_EXT_GLYPH_FALLBACK;
  return (
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" ` +
    `style="flex:0 0 auto;" fill="none" stroke="${accent}" stroke-width="1.6" ` +
    `stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
  );
}

// Sibling extensions probed for each chapter tile. The IceOff
// handbook ships as multi-format (html + md + pdf + docx + csv etc.),
// so instead of hardcoding which variants exist per chapter we HEAD-
// probe at render time and surface whichever files are actually
// present as tiny format pills next to the row.
const ICEOFF_PROBE_EXTS = [
  "html",
  "md",
  "pdf",
  "docx",
  "doc",
  "csv",
  "xlsx",
  "xls",
  "txt",
  "json",
];
// Cache probe results per base path so the strip doesn't re-fetch on
// every folder-tab switch (renderIceoffVirtualSnippets runs each time
// the "IceOff" snippet-folder is shown).
const _iceoffProbeCache = new Map();

async function probeIceoffSiblingFormats(href) {
  if (!href) return [];
  const lastDot = href.lastIndexOf(".");
  const base = lastDot >= 0 ? href.slice(0, lastDot) : href;
  const primaryExt = lastDot >= 0 ? href.slice(lastDot + 1).toLowerCase() : "";
  if (_iceoffProbeCache.has(base)) return _iceoffProbeCache.get(base);
  const results = await Promise.all(
    ICEOFF_PROBE_EXTS.map(async (ext) => {
      const url = `${base}.${ext}`;
      try {
        const r = await fetch(url, { method: "HEAD", cache: "no-store" });
        if (!r.ok) return null;
        return { ext, url, primary: ext === primaryExt };
      } catch (_) {
        return null;
      }
    }),
  );
  const found = results.filter(Boolean);
  _iceoffProbeCache.set(base, found);
  return found;
}

function renderIceoffVirtualSnippets() {
  ICEOFF_VIRTUAL_TILES.forEach((tile) => {
    // File name shown in the row — either basename of href, or the
    // synthetic one we set on the SmartProj tile. "ext" drives the
    // colour tint for the flake + filename pill.
    const fileName =
      tile.fileName ||
      (tile.href ? tile.href.split("/").pop() : tile.label + ".html");
    const ext = (fileName.split(".").pop() || "").toLowerCase();
    const accent = ICEOFF_EXT_COLOR[ext] || tile.color;
    const gid = `iceoffTileGrad-${tile.id}`;

    // IceOff tiles render as compact single-line rows that span the
    // full grid width — one tile per row so the list scrolls when
    // many chapters are added (instead of every tile getting squashed
    // when the section's max-height kicks in). Visually matches the
    // single-line-mode rows used by the rest of the snippet folders.
    const el = document.createElement("div");
    el.className = "library-item iceoff-virtual-tile";
    el.dataset.iceoffTile = tile.id;
    el.title = `${tile.label} — ${fileName}\nOpen in Smart Iceoff`;
    el.style.cssText =
      `position:relative;cursor:pointer;border:1px solid ${accent}55;` +
      `background:linear-gradient(135deg, ${accent}14, ${accent}03);` +
      // Full-row, fixed-height single-line tile.
      `grid-column:1 / -1;height:auto;min-height:32px;padding:6px 10px;` +
      `display:flex;align-items:center;gap:8px;text-align:left;`;
    el.innerHTML = `
      <svg class="iceoff-file-flake" viewBox="0 0 64 64" width="20" height="20" aria-hidden="true" style="flex:0 0 auto;">
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#06b6d4"/>
            <stop offset="50%" stop-color="#ffffff"/>
            <stop offset="100%" stop-color="${accent}"/>
            <animate attributeName="x1" values="-100%;0%;-100%" dur="5s" repeatCount="indefinite"/>
            <animate attributeName="x2" values="0%;100%;0%" dur="5s" repeatCount="indefinite"/>
          </linearGradient>
        </defs>
        <g class="ice-flake">
          <g class="ice-spark" stroke="url(#${gid})">
            <line x1="32" y1="12" x2="32" y2="22"/>
            <line x1="32" y1="42" x2="32" y2="52"/>
            <line x1="12" y1="32" x2="22" y2="32"/>
            <line x1="42" y1="32" x2="52" y2="32"/>
            <line x1="18" y1="18" x2="25" y2="25"/>
            <line x1="39" y1="39" x2="46" y2="46"/>
            <line x1="46" y1="18" x2="39" y2="25"/>
            <line x1="25" y1="39" x2="18" y2="46"/>
          </g>
        </g>
        <circle class="ice-core" cx="32" cy="32" r="5.5" fill="url(#${gid})"/>
      </svg>
      <span class="iceoff-tile-label" style="flex:1 1 auto;font-size:12px;font-weight:600;color:${accent};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(tile.label)}</span>
      <span class="iceoff-tile-filename" style="flex:0 0 auto;font-size:10px;color:var(--text-muted,#94a3b8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40%;">${escapeHtml(fileName)}</span>
      <!-- Hidden action button — preserves the existing click-delegate
           wiring (data-iceoff-tile → handleSnippetActions) so the whole
           tile still opens the chapter / SmartProj on click. -->
      <button class="snippet-action-btn send-to-iceoff-btn" data-app="iceoff" data-iceoff-tile="${tile.id}" title="Open in Smart IceOff" style="opacity:0;pointer-events:none;width:0;height:0;padding:0;border:0;position:absolute;"></button>
    `;
    textSnippetsContainer.appendChild(el);
  });
}

function openIceoffVirtualTile(tileId) {
  const tile = ICEOFF_VIRTUAL_TILES.find((t) => t.id === tileId);
  if (!tile) return;
  const payload = {
    source: "clipboard-manager",
    ts: Date.now(),
    mode: tile.mode,
    href: tile.href || null,
    label: tile.label,
    // For chapter mode the iceoff loader fetches the href and uses the
    // existing chapter-injection pipeline. For smartproj mode it
    // creates a fresh default .smartproj-backed tab.
    html:
      tile.mode === "smartproj"
        ? "<h1>Default SmartProj</h1><p>Fresh scaffold opened from Clipboard → IceOff tab.</p>"
        : `<!-- iceoff-chapter:${tile.href} -->`,
  };
  try {
    localStorage.setItem("smart-iceoff:pendingInsert", JSON.stringify(payload));
  } catch (_) {}
  openClipboardApp("iceoff");
  showToast(`Opened ${tile.label} in Smart Iceoff`, "success");
}

// Create the fake Enigma item that looks like a snippet
function createEnigmaFakeItem() {
  const element = document.createElement("div");
  element.className = "library-item enigma-trigger-item";
  element.id = "enigmaFakeSnippet";

  // Use ClipboardVault state for consistency
  const isUnlocked = ClipboardVault.isUnlocked || enigmaIsDecrypted;

  // Locked = red/orange border, Unlocked = green border
  element.style.cssText = isUnlocked
    ? "border: 1px solid rgba(74,222,128,0.5); cursor: pointer; opacity: 0.9; background: rgba(74,222,128,0.05);"
    : "border: 1px dashed rgba(239,68,68,0.4); cursor: pointer; opacity: 0.8; background: rgba(239,68,68,0.03);";

  element.title = isUnlocked
    ? "🔓 Unlocked (click to manage)"
    : "🔐 Locked - click to unlock";

  const statusIcon = isUnlocked ? "🔓" : "🔐";
  const statusText = isUnlocked ? "30s" : "•••";
  // Green for unlocked, red for locked
  const statusColor = isUnlocked ? "#4ade80" : "#ef4444";

  element.innerHTML = `
        <div class="library-preview" style="display: flex; align-items: center; gap: 4px; font-size: 10px; color: ${statusColor}; user-select: none;">
            <span style="font-size: 12px;">${statusIcon}</span>
            <span style="letter-spacing: 1px;">${statusText}</span>
        </div>
    `;

  element.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();
    // Use unified vault popup
    ClipboardVault.showVaultPopup({
      headerTitle: "General Folder",
      context: "enigma",
      onUnlock: () => {
        // Update enigma state for legacy compatibility
        enigmaIsDecrypted = true;
        enigmaUnlocked = true;
        renderSnippets(getStoredSnippets());
        ClipboardVault.updateVaultUI();
      },
    });
  });

  return element;
}

function createSnippetElement(snippet) {
  const element = document.createElement("div");
  element.className = "library-item";
  element.dataset.type = "text";
  element.dataset.id = snippet.id;
  element.dataset.folder = snippet.folder || "general";
  // Mark iceoff items with file-type for color styling
  element.dataset.fileType =
    (snippet.folder || "") === "code" ? "code" : "text";

  // Check if vault is locked - only encrypt when VIEWING General folder
  // When in "All" view, show all snippets readable
  const isViewingGeneralTab = currentSnippetFolder === "general";
  const isInGeneralFolder = (snippet.folder || "general") === "general";
  const isEncrypted =
    isViewingGeneralTab &&
    isInGeneralFolder &&
    hasEnigmaPassword() &&
    !enigmaIsDecrypted;

  // Snippets can be dragged to folder tabs for quick re-classification.
  element.draggable = !isEncrypted;
  if (!isEncrypted) {
    element.addEventListener("dragstart", (event) => {
      draggingSnippetId = snippet.id;
      element.classList.add("dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/x-smart-snippet-id", snippet.id);
      }
    });
    element.addEventListener("dragend", () => {
      draggingSnippetId = null;
      element.classList.remove("dragging");
      document
        .querySelectorAll(".snippet-folder-btn.drag-over")
        .forEach((btn) => btn.classList.remove("drag-over"));
    });
  }

  if (isEncrypted) {
    // Show encrypted/scrambled content
    element.dataset.content = ""; // Don't allow copy
    element.style.cssText = "opacity: 0.6; cursor: not-allowed;";
    element.title = "🔒 Content encrypted. Click 🔐 Enigma to unlock.";

    const scrambled = "•".repeat(Math.min(snippet.content.length, 20)) + "...";

    element.innerHTML = `
            <div class="library-preview" style="color: var(--text-muted); font-family: monospace; letter-spacing: 2px; user-select: none;">${scrambled}</div>
            <div class="snippet-actions" style="opacity: 0.3; pointer-events: none;">
                <span style="font-size: 10px;">🔒</span>
            </div>
        `;
  } else {
    // Show normal content
    element.dataset.content = snippet.content;

    // Determine preview length based on view mode
    const snippetSection = document.getElementById("snippetSection");
    const viewMode = snippetSection?.classList.contains("full-text-mode")
      ? "full-text"
      : snippetSection?.classList.contains("single-line-mode")
        ? "single-line"
        : "default";

    let preview;
    if (viewMode === "full-text") {
      preview = snippet.content; // Show full content
    } else if (viewMode === "single-line") {
      preview = snippet.content.replace(/\n/g, " ").substring(0, 80); // Flat, longer
      if (snippet.content.length > 80) preview += "...";
    } else {
      preview =
        snippet.content.length > 40
          ? snippet.content.substring(0, 40) + "..."
          : snippet.content;
    }

    // Get folder info for tooltip
    const folderName = getFolderDisplayName(snippet.folder);
    const hasHtml =
      typeof snippet.html === "string" && snippet.html.trim().length > 0;
    element.title = `📁 ${folderName}${hasHtml ? " · HTML" : ""}\n\n${snippet.content.substring(0, 100)}${snippet.content.length > 100 ? "..." : ""}`;

    const htmlBadge = hasHtml
      ? '<span class="snippet-html-badge" title="Rich HTML preserved" style="position:absolute;top:3px;left:3px;padding:0 4px;border-radius:3px;background:rgba(168,85,247,.35);color:#fff;font-size:9px;font-weight:600;letter-spacing:.04em;">&lt;/&gt;</span>'
      : "";
    element.style.position = "relative";
    // The launcher now occupies the old move-slot next to edit/delete:
    // code snippets open Smart Editor, all others open Smart Iceoff.
    const isCodeSnippet = (snippet.folder || "") === "code";
    const launcherBtn = isCodeSnippet
      ? `
                <button class="snippet-action-btn send-to-editor-btn" data-app="code" data-id="${snippet.id}" title="Open in Smart Code Editor">
                    <img class="send-to-editor-icon" src="assets/widgets/icons/code.svg" alt="" />
                </button>`
      : `
                <button class="snippet-action-btn send-to-iceoff-btn" data-app="iceoff" data-id="${snippet.id}" title="Open in Smart IceOff">
            <img class="send-to-iceoff-icon" src="assets/widgets/icons/iceo.svg" alt="" />
                </button>`;
    element.innerHTML = `
            ${htmlBadge}
            <div class="library-preview">${escapeHtml(preview)}</div>
        <div class="snippet-actions">${launcherBtn}
                <button class="snippet-action-btn edit-snippet-btn" data-id="${snippet.id}">
                    <svg viewBox="0 0 24 24">
                        <path d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z" />
                    </svg>
                </button>
                <button class="snippet-action-btn delete-snippet-btn" data-id="${snippet.id}">
                    <svg viewBox="0 0 24 24">
                        <path d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z" />
                    </svg>
                </button>
            </div>
        `;
  }

  return element;
}

function getFolderDisplayName(folderId) {
  if (!folderId || folderId === "general") return "General";
  if (folderId === "code") return "Code";
  if (folderId === "templates") return "Templates";

  // Check custom folders
  const customFolder = customSnippetFolders.find((f) => f.id === folderId);
  return customFolder ? customFolder.name : "General";
}

function handleSnippetActions(e) {
  const editBtn = e.target.closest(".edit-snippet-btn");
  const deleteBtn = e.target.closest(".delete-snippet-btn");
  const saveBtn = e.target.closest(".save-snippet-btn");
  const cancelBtn = e.target.closest(".cancel-edit-btn");
  const iceoffBtn = e.target.closest(".send-to-iceoff-btn");
  const editorBtn = e.target.closest(".send-to-editor-btn");
  // Virtual-tile rows: the whole row is clickable (filename + flake),
  // no action pill needed. data-iceoff-tile on the .library-item
  // opens the chapter/smartproj. This runs BEFORE the regular iceoff
  // branch so explicit action-button clicks still work if present.
  // Format-pill clicks (sibling .md/.pdf/.docx variants auto-listed
  // from assets/docs/*) short-circuit here so the pill's own <a>
  // navigation runs instead of the whole-row iceoff opener.
  if (e.target.closest(".iceoff-format-pill")) return;
  const virtualTile = e.target.closest(".iceoff-virtual-tile");
  if (virtualTile && !iceoffBtn && virtualTile.dataset.iceoffTile) {
    openIceoffVirtualTile(virtualTile.dataset.iceoffTile);
    return;
  }

  if (iceoffBtn) {
    // Virtual IceOff-tab tiles route to the chapter/smartproj opener;
    // stored snippets route to the live-sync Clipboard-tab opener.
    if (iceoffBtn.dataset.iceoffTile) {
      openIceoffVirtualTile(iceoffBtn.dataset.iceoffTile);
    } else {
      sendSnippetToIceoff(iceoffBtn.dataset.id);
    }
  } else if (editorBtn) {
    sendSnippetToEditor(editorBtn.dataset.id);
  } else if (editBtn) {
    startEditingSnippet(editBtn.dataset.id);
  } else if (deleteBtn) {
    deleteSnippet(deleteBtn.dataset.id);
  } else if (saveBtn) {
    saveEditingSnippet(saveBtn.dataset.id);
  } else if (cancelBtn) {
    cancelEditingSnippet(cancelBtn.dataset.id);
  }
}

const CLIPBOARD_APP_IDS = new Set([
  "clip",
  "api",
  "svg",
  "iceoff",
  "code",
  "3d",
]);

function openClipboardApp(appId) {
  const normalizedId = String(appId || "").trim().toLowerCase();
  if (!CLIPBOARD_APP_IDS.has(normalizedId)) {
    console.warn("Clipboard: Unknown app ID", appId);
    return false;
  }

  if (window.SmartNav?.openApp) {
    return window.SmartNav.openApp(normalizedId, {
      source: "clipboard-manager",
    });
  }

  // Compatibility fallback for older snapshots that do not yet include
  // SmartNav.openApp(). Keep the same app-ID message/launcher contract.
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "smart-widget",
        action: "open-app",
        data: {
          app: normalizedId,
          source: "clipboard-manager",
        },
      },
      "*",
    );
    return true;
  }

  const url = new URL("index.html", window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("app", normalizedId);
  window.location.assign(url.href);
  return true;
}
window.openClipboardApp = openClipboardApp;

function sendSnippetToIceoff(snippetId) {
  const snippet = getStoredSnippets().find((s) => s.id === snippetId);
  if (!snippet) return;
  // Hand-off payload: iceoff reads this on startup and opens a live
  // "Clipboard" tab bound to the originating snippet. Subsequent edits
  // to the snippet in this manager are broadcast over the same key so
  // the Clipboard tab auto-updates without a page reload.
  const hasHtml =
    typeof snippet.html === "string" && snippet.html.trim().length > 0;
  const payloadHtml = hasHtml
    ? snippet.html
    : escapeHtml(snippet.content || "").replace(/\n/g, "<br>");
  const payload = {
    html: payloadHtml,
    text: snippet.content || "",
    source: "clipboard-manager",
    snippetId: snippet.id,
    mode: "clipboard-tab", // tells iceoff to open a tab, not a text frame
    tabTitle: "Clipboard",
    ts: Date.now(),
  };
  try {
    localStorage.setItem("smart-iceoff:pendingInsert", JSON.stringify(payload));
  } catch (_) {}

  openClipboardApp("iceoff");
  showToast(
    hasHtml
      ? "Opened Clipboard tab in Smart Iceoff"
      : "Opened Clipboard tab in Smart Iceoff",
    "success",
  );
}

// Hand a "code" snippet off to smart-editor as a new VFS file.
// Opens smart-editor inside the embedded overlay (same UX pattern as
// iceoff): user clicks ← Back to return, ↗ Fullpage to pop out. While
// the embed is open the editor auto-saves any change back into the
// snippet (live-sync via postMessage on a debounce).
function sendSnippetToEditor(snippetId) {
  const snippet = getStoredSnippets().find((s) => s.id === snippetId);
  if (!snippet) return;
  const content = snippet.content || "";
  // Extension guess: respect snippet.name if it has one, else sniff from
  // the first non-empty line. Default to .txt — the editor will still
  // open it; the user can rename later.
  const guessExt = (text) => {
    const head = (text || "").trim().slice(0, 200);
    if (/^<!doctype html|<html[\s>]/i.test(head)) return "html";
    if (/^<\?xml|<svg[\s>]/i.test(head)) return "svg";
    if (/^\s*\{[\s\S]*[:,]/m.test(head) && /"/.test(head)) return "json";
    if (/^\s*(import |export |const |let |var |function |class )/m.test(head))
      return "js";
    if (/^\s*(def |class |import |from .+ import )/m.test(head)) return "py";
    if (/^\s*#include|int main\s*\(/.test(head)) return "c";
    if (/[#.][\w-]+\s*\{[\s\S]*?[a-z-]+\s*:/m.test(head)) return "css";
    if (/^\s*#{1,6}\s|\n\s*-\s|\n\s*\d+\.\s/.test(head)) return "md";
    return "txt";
  };
  let name = (snippet.name || "").trim();
  if (!name) {
    const firstLine = (content.split("\n")[0] || "").slice(0, 32);
    name = (firstLine.replace(/[^\w\-. ]+/g, "").trim() || "snippet").replace(
      /\s+/g,
      "-",
    );
  }
  if (!/\.[a-z0-9]+$/i.test(name)) {
    name += "." + guessExt(content);
  }
  const payload = {
    id: snippet.id,
    name,
    content,
    folder: snippet.folder || "code",
    source: "clipboard-manager",
    mode: "embed",
    ts: Date.now(),
  };
  try {
    localStorage.setItem("smart-editor:pendingOpen", JSON.stringify(payload));
  } catch (_) {}

  openClipboardApp("code");
  showToast(`Editing "${name}" in Smart Editor`, "success");
}

/* ────────────────────────────────────────────────────────────────────
   Smart Editor embed overlay — mirrors the IceOff embed pattern.
   smart-editor.html?embed=true renders with a slim toolbar exposing
   ← Back and ↗ Fullpage; both signal back here via postMessage.
   While open, edits to the bound snippet's file are streamed back
   through {type:"editor:save", id, content} and patch the snippet
   record on a 350ms debounce so the clipboard list stays in sync.
──────────────────────────────────────────────────────────────────── */
let _editorEmbedPayload = null;

function openEditorEmbed({ payload } = {}) {
  const overlay = document.getElementById("editorEmbedOverlay");
  const frame = document.getElementById("editorEmbedFrame");
  if (!overlay || !frame) {
    // Fallback: open in a separate window if the overlay markup is
    // missing (older clipboard-manager.html snapshots).
    openClipboardApp("code");
    return;
  }
  _editorEmbedPayload = payload || null;
  frame.src = "smart-editor.html?embed=true&t=" + Date.now();
  overlay.style.display = "block";
}

function closeEditorEmbed() {
  const overlay = document.getElementById("editorEmbedOverlay");
  const frame = document.getElementById("editorEmbedFrame");
  if (frame) frame.src = "about:blank";
  if (overlay) overlay.style.display = "none";
  _editorEmbedPayload = null;
}

function popoutEditorEmbed() {
  // Re-stage the payload so the standalone window picks it up cleanly.
  try {
    if (_editorEmbedPayload) {
      localStorage.setItem(
        "smart-editor:pendingOpen",
        JSON.stringify(_editorEmbedPayload),
      );
    }
  } catch (_) {}
  closeEditorEmbed();
  openClipboardApp("code");
}

// Apply an editor:save message to the matching snippet, debounced so a
// rapid stream of keystrokes only writes once. Broadcasts the same
// change events used by the rest of the manager so the UI refreshes.
const _editorSaveTimers = new Map();
function patchSnippetFromEditor(id, content) {
  if (!id) return;
  if (_editorSaveTimers.has(id)) clearTimeout(_editorSaveTimers.get(id));
  _editorSaveTimers.set(
    id,
    setTimeout(() => {
      _editorSaveTimers.delete(id);
      try {
        const list = getStoredSnippets();
        const i = list.findIndex((s) => s.id === id);
        if (i === -1) return;
        if (list[i].content === content) return; // no-op
        list[i].content = content;
        list[i].updated = Date.now();
        // Drop any cached html — content is the source of truth now.
        delete list[i].html;
        localStorage.setItem("custom-text-snippets", JSON.stringify(list));
        window.dispatchEvent(
          new CustomEvent("smart-text-snippets:change", {
            detail: { kind: "snippets" },
          }),
        );
        try {
          window.smartTerminal?.emit("clipboard:changed", {
            kind: "snippets",
            id,
          });
        } catch (_) {}
      } catch (e) {
        console.warn("editor:save patch failed:", e);
      }
    }, 350),
  );
}

/* ────────────────────────────────────────────────────────────────────
   IceOff embed overlay — shows smart-iceoff.html inside the clipboard
   manager (instead of opening a separate window) so the user stays in
   the same SPA frame. The Back button closes the overlay; the Save
/* ────────────────────────────────────────────────────────────────────
   IceOff embed overlay — shows smart-iceoff.html inside the clipboard
   manager (instead of opening a separate window) so the user stays in
   the same SPA frame. Chrome is intentionally minimal: a single
   floating ← back button overlays the frame; the "fullpage" / popout
   action is exposed inside IceOff's own toolbar (embed-mode injection
   in smart-iceoff.html) and reaches us via postMessage. Snippets
   persist via IceOff's own Export flow + the upcoming auto-save
   pipeline — no save button is needed at this layer.
──────────────────────────────────────────────────────────────────── */
let _iceoffEmbedPayload = null;

function openIceoffEmbed({ payload } = {}) {
  const overlay = document.getElementById("iceoffEmbedOverlay");
  const frame = document.getElementById("iceoffEmbedFrame");
  if (!overlay || !frame) {
    // Fall back to legacy behaviour if the overlay markup isn't
    // present (e.g. older clipboard-manager.html snapshots).
    openClipboardApp("iceoff");
    return;
  }
  _iceoffEmbedPayload = payload || null;
  // ?embed=true tells smart-iceoff.html to render in compact embedded
  // mode (consistent with how other widgets opt-in via `embed-mode`).
  frame.src = "smart-iceoff.html?embed=true&t=" + Date.now();
  overlay.style.display = "block";
}

function closeIceoffEmbed() {
  const overlay = document.getElementById("iceoffEmbedOverlay");
  const frame = document.getElementById("iceoffEmbedFrame");
  if (frame) frame.src = "about:blank";
  if (overlay) overlay.style.display = "none";
  _iceoffEmbedPayload = null;
}

function popoutIceoffEmbed() {
  // Re-stage the payload so the new window picks it up cleanly, then
  // close the embed and open the standalone window.
  try {
    if (_iceoffEmbedPayload) {
      localStorage.setItem(
        "smart-iceoff:pendingInsert",
        JSON.stringify(_iceoffEmbedPayload),
      );
    }
  } catch (_) {}
  closeIceoffEmbed();
  openClipboardApp("iceoff");
}

document.addEventListener("DOMContentLoaded", () => {
  const backBtn = document.getElementById("iceoffEmbedBackBtn");
  backBtn?.addEventListener("click", closeIceoffEmbed);
  // The IceOff iframe (in embed mode) posts {type:"iceoff:back"} or
  // {type:"iceoff:popout"} when the user activates the matching
  // toolbar buttons it injects in embed mode. The Smart Editor embed
  // posts the parallel {type:"editor:back"|"editor:popout"|"editor:save"}.
  window.addEventListener("message", (e) => {
    const t = e?.data?.type;
    if (t === "iceoff:back") closeIceoffEmbed();
    else if (t === "iceoff:popout") popoutIceoffEmbed();
    else {
      const frame = document.getElementById("editorEmbedFrame");
      if (!frame?.contentWindow || e.source !== frame.contentWindow) return;
      let result;
      try {
        result = validateMessageEvent(e, {
          expectedSource: frame.contentWindow,
          expectedOrigin: expectedFrameOrigin(frame),
          allowedTypes: new Set(["editor:back", "editor:popout", "editor:save"]),
          payloadValidators: {
            "editor:save": (payload) =>
              typeof payload.id === "string" &&
              payload.id.length > 0 &&
              typeof payload.content === "string",
          },
        });
      } catch (error) {
        console.warn("[clipboard] rejected editor message:", error.message);
        return;
      }
      if (!result.ok) {
        console.warn("[clipboard] rejected editor message:", result.reason);
        return;
      }
      const message = result.envelope;
      if (message.type === "editor:back") closeEditorEmbed();
      else if (message.type === "editor:popout") popoutEditorEmbed();
      else if (message.type === "editor:save") {
        patchSnippetFromEditor(message.payload.id, message.payload.content);
      }
    }
  });
  // Esc closes whichever embed is currently open.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const ico = document.getElementById("iceoffEmbedOverlay");
    const ed = document.getElementById("editorEmbedOverlay");
    if (ico?.style.display === "block") closeIceoffEmbed();
    else if (ed?.style.display === "block") closeEditorEmbed();
  });
});

/* ─── Live-sync: whenever any snippet changes, broadcast the latest
   html/text of each snippet the iceoff window has bound a Clipboard
   tab to. Iceoff listens on the same storage key and updates the tab
   in place. Using localStorage keys is sufficient for cross-window
   sync within the same origin. */
(function wireClipboardTabLiveSync() {
  const BROADCAST_KEY = "smart-iceoff:clipboardSync";
  const onChange = () => {
    try {
      const snippets = getStoredSnippets();
      const snapshot = {};
      for (const s of snippets) {
        snapshot[s.id] = {
          html:
            typeof s.html === "string" && s.html.trim()
              ? s.html
              : escapeHtml(s.content || "").replace(/\n/g, "<br>"),
          text: s.content || "",
          ts: Date.now(),
        };
      }
      localStorage.setItem(BROADCAST_KEY, JSON.stringify(snapshot));
    } catch (_) {}
  };
  document.addEventListener("smart-text-snippets:change", onChange);
  // Seed once so a tab opened before any edit still gets current content.
  setTimeout(onChange, 0);
})();

/* ╔══════════════════════════════════════════════════════════════════╗
   ║  AGENT / CODING GUIDELINES — NO NATIVE BROWSER DIALOGS           ║
   ╠══════════════════════════════════════════════════════════════════╣
   ║  Never call window.alert / window.prompt / window.confirm        ║
   ║  inside widget UI code. They:                                    ║
   ║    • block the whole page (freeze animations, abort SMIL, kill   ║
   ║      <iframe> message-passing),                                  ║
   ║    • are blocked outright in cross-origin iframes,               ║
   ║    • look alien on top of the SmΔrt dark/light themes,           ║
   ║    • break automation / agent-driven tests (no DOM hook).        ║
   ║                                                                  ║
   ║  Use these in-DOM helpers instead (defined below):               ║
   ║    • showChoiceMenu(anchorEl, options)  → Promise<value|null>    ║
   ║        Scrollable list popover anchored near a trigger element.  ║
   ║        Replaces `prompt("pick a number…")` enumerations.         ║
   ║    • showConfirmDialog(message, opts?)  → Promise<boolean>       ║
   ║        Themed modal for yes/no. Replaces `confirm(...)`.         ║
   ║    • showPromptDialog(message, opts?)   → Promise<string|null>   ║
   ║        Themed modal with an input. Replaces `prompt(...)`.       ║
   ║    • showToast(message, type)          → fire-and-forget notice. ║
   ║        Replaces `alert(...)` when no response is needed.         ║
   ║                                                                  ║
   ║  All helpers return Promises so agent flows can `await` them and ║
   ║  they auto-restore focus to the original trigger on close.       ║
   ╚══════════════════════════════════════════════════════════════════╝ */

/**
 * Popover menu of selectable options, anchored next to a trigger element.
 * Each option is { value, label, icon?, hint?, disabled? }.
 * Resolves to the chosen `value` or null if the user dismissed it.
 */
function showChoiceMenu(anchorEl, options, config = {}) {
  return new Promise((resolve) => {
    // Strip any previous stray menu — only one at a time.
    document.querySelectorAll(".smart-choice-menu").forEach((n) => n.remove());
    const menu = document.createElement("div");
    menu.className = "smart-choice-menu";
    menu.setAttribute("role", "menu");
    menu.style.cssText = [
      "position:fixed",
      "z-index:2147483000",
      "min-width:220px",
      "max-width:320px",
      "max-height:55vh",
      "overflow-y:auto",
      "padding:6px",
      "border-radius:10px",
      "background:var(--panel-bg, #1f2937)",
      "color:var(--text-color, #f1f5f9)",
      "border:1px solid rgba(125,211,252,.35)",
      "box-shadow:0 10px 32px rgba(0,0,0,.45)",
      "font-size:13px",
      "animation:smart-menu-in .12s ease-out",
    ].join(";");
    if (config.title) {
      const header = document.createElement("div");
      header.textContent = config.title;
      header.style.cssText =
        "padding:4px 8px 6px;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--text-muted,#94a3b8);";
      menu.appendChild(header);
    }
    const list = document.createElement("div");
    list.style.cssText = "display:flex;flex-direction:column;gap:2px;";
    menu.appendChild(list);
    options.forEach((opt) => {
      const item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.disabled = !!opt.disabled;
      item.dataset.value = opt.value;
      item.style.cssText = [
        "display:flex",
        "align-items:center",
        "gap:8px",
        "padding:8px 10px",
        "border:none",
        "border-radius:6px",
        "background:transparent",
        "color:inherit",
        "text-align:left",
        "font:inherit",
        "cursor:pointer",
        opt.disabled ? "opacity:.45;cursor:not-allowed" : "",
      ]
        .filter(Boolean)
        .join(";");
      item.onmouseenter = () => {
        if (!opt.disabled) item.style.background = "rgba(125,211,252,.18)";
      };
      item.onmouseleave = () => {
        item.style.background = "transparent";
      };
      item.innerHTML = `
        ${opt.icon ? `<span style="width:18px;text-align:center;">${opt.icon}</span>` : ""}
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(opt.label)}</span>
        ${opt.hint ? `<span style="font-size:11px;color:var(--text-muted,#94a3b8);">${escapeHtml(opt.hint)}</span>` : ""}
      `;
      item.addEventListener("click", () => {
        if (opt.disabled) return;
        close(opt.value);
      });
      list.appendChild(item);
    });
    document.body.appendChild(menu);
    // Anchor positioning — prefer placing below the trigger, but flip
    // above if we'd overflow the viewport.
    const rect = anchorEl?.getBoundingClientRect?.() || {
      left: window.innerWidth / 2 - 110,
      bottom: window.innerHeight / 2 - 100,
      top: window.innerHeight / 2 - 100,
    };
    const mh = menu.offsetHeight;
    const mw = menu.offsetWidth;
    let top = rect.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 6);
    let left = Math.min(rect.left, window.innerWidth - mw - 8);
    left = Math.max(8, left);
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
    function close(value) {
      document.removeEventListener("mousedown", onDocClick, true);
      document.removeEventListener("keydown", onKey, true);
      menu.remove();
      // Return focus to the trigger so keyboard flow stays sane.
      if (anchorEl && typeof anchorEl.focus === "function") {
        try {
          anchorEl.focus();
        } catch (_) {
          /* detached */
        }
      }
      resolve(value);
    }
    function onDocClick(e) {
      if (!menu.contains(e.target)) close(null);
    }
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        close(null);
      }
    }
    setTimeout(() => {
      document.addEventListener("mousedown", onDocClick, true);
      document.addEventListener("keydown", onKey, true);
      const first = menu.querySelector("button:not([disabled])");
      if (first) first.focus();
    }, 0);
  });
}

/** Themed yes/no dialog replacing native `confirm`. */
function showConfirmDialog(message, config = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "smart-modal-overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;";
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" style="
        min-width:260px;max-width:90vw;padding:18px;border-radius:12px;
        background:var(--panel-bg,#1f2937);color:var(--text-color,#f1f5f9);
        border:1px solid rgba(125,211,252,.35);box-shadow:0 18px 48px rgba(0,0,0,.6);
        font-size:13px;line-height:1.45;">
        ${config.title ? `<h3 style="margin:0 0 8px;font-size:14px;">${escapeHtml(config.title)}</h3>` : ""}
        <div style="margin-bottom:14px;white-space:pre-wrap;">${escapeHtml(message)}</div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button data-v="0" style="padding:6px 12px;border-radius:6px;border:1px solid rgba(148,163,184,.4);background:transparent;color:inherit;cursor:pointer;">${escapeHtml(config.cancelLabel || "Cancel")}</button>
          <button data-v="1" style="padding:6px 12px;border-radius:6px;border:1px solid rgba(125,211,252,.6);background:rgba(125,211,252,.18);color:inherit;cursor:pointer;font-weight:600;">${escapeHtml(config.confirmLabel || "Confirm")}</button>
        </div>
      </div>`;
    function done(v) {
      document.removeEventListener("keydown", onKey, true);
      overlay.remove();
      resolve(v);
    }
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        done(false);
      } else if (e.key === "Enter") {
        e.preventDefault();
        done(true);
      }
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(false);
      const btn = e.target.closest("button[data-v]");
      if (btn) done(btn.dataset.v === "1");
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(overlay);
    overlay.querySelector('button[data-v="1"]').focus();
  });
}

/** Themed text-input dialog replacing native `prompt`. */
function showPromptDialog(message, config = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "smart-modal-overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;";
    overlay.innerHTML = `
      <form role="dialog" aria-modal="true" style="
        min-width:280px;max-width:92vw;padding:18px;border-radius:12px;
        background:var(--panel-bg,#1f2937);color:var(--text-color,#f1f5f9);
        border:1px solid rgba(125,211,252,.35);box-shadow:0 18px 48px rgba(0,0,0,.6);
        font-size:13px;line-height:1.45;">
        ${config.title ? `<h3 style="margin:0 0 8px;font-size:14px;">${escapeHtml(config.title)}</h3>` : ""}
        <label style="display:block;margin-bottom:8px;white-space:pre-wrap;">${escapeHtml(message)}</label>
        <input type="text" value="${escapeHtml(config.defaultValue || "")}" style="
          width:100%;padding:6px 8px;border-radius:6px;border:1px solid rgba(148,163,184,.4);
          background:rgba(0,0,0,.25);color:inherit;font:inherit;margin-bottom:14px;"/>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" data-v="cancel" style="padding:6px 12px;border-radius:6px;border:1px solid rgba(148,163,184,.4);background:transparent;color:inherit;cursor:pointer;">${escapeHtml(config.cancelLabel || "Cancel")}</button>
          <button type="submit" style="padding:6px 12px;border-radius:6px;border:1px solid rgba(125,211,252,.6);background:rgba(125,211,252,.18);color:inherit;cursor:pointer;font-weight:600;">${escapeHtml(config.confirmLabel || "OK")}</button>
        </div>
      </form>`;
    const form = overlay.querySelector("form");
    const input = overlay.querySelector("input");
    function done(v) {
      document.removeEventListener("keydown", onKey, true);
      overlay.remove();
      resolve(v);
    }
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        done(null);
      }
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(null);
      if (e.target.dataset?.v === "cancel") done(null);
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      done(input.value);
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(overlay);
    input.focus();
    input.select();
  });
}

// Expose for other modules / agent tooling.
window.showChoiceMenu = showChoiceMenu;
window.showConfirmDialog = showConfirmDialog;
window.showPromptDialog = showPromptDialog;

// One-time keyframe injection so the popover fade-in has a home.
(function injectMenuStyles() {
  if (document.getElementById("smart-menu-styles")) return;
  const style = document.createElement("style");
  style.id = "smart-menu-styles";
  style.textContent = `
    @keyframes smart-menu-in {
      from { opacity: 0; transform: translateY(-4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .smart-choice-menu button:focus-visible {
      outline: 2px solid rgba(125,211,252,.7);
      outline-offset: -2px;
    }
  `;
  document.head.appendChild(style);
})();

function moveSnippetToSpecificFolder(
  snippetId,
  folderId,
  { showSuccessToast = false, folderLabel = null } = {},
) {
  const snippets = getStoredSnippets();
  const snippetIndex = snippets.findIndex((s) => s.id === snippetId);
  if (snippetIndex === -1) return false;
  if (snippets[snippetIndex].folder === folderId) return true;

  snippets[snippetIndex].folder = folderId;
  saveSnippets(snippets);
  renderSnippets(snippets);

  if (showSuccessToast) {
    const label = folderLabel || getFolderDisplayName(folderId);
    showToast(`Moved to ${label}`, "success");
  }
  return true;
}

function startEditingSnippet(snippetId) {
  const snippetElement = document.querySelector(
    `.library-item[data-id="${snippetId}"]`,
  );
  if (!snippetElement) return;

  const content = snippetElement.dataset.content;

  snippetElement.innerHTML = `
        <div class="snippet-edit-container">
            <textarea class="snippet-edit-textarea">${content}</textarea>
            <div class="snippet-edit-actions">
                <button class="save-snippet-btn" data-id="${snippetId}">Save</button>
                <button class="cancel-edit-btn" data-id="${snippetId}">Cancel</button>
            </div>
        </div>
    `;

  const textarea = snippetElement.querySelector("textarea");
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

function saveEditingSnippet(snippetId) {
  const snippetElement = document.querySelector(
    `.library-item[data-id="${snippetId}"]`,
  );
  if (!snippetElement) return;

  const textarea = snippetElement.querySelector("textarea");
  const newContent = textarea.value.trim();

  if (!newContent) return;

  snippetElement.dataset.content = newContent;

  let snippets = getStoredSnippets();
  const index = snippets.findIndex((s) => s.id === snippetId);

  if (index !== -1) {
    snippets[index].content = newContent;
    saveSnippets(snippets);
  }

  const snippet = snippets.find((s) => s.id === snippetId);
  if (snippet) {
    const updatedElement = createSnippetElement(snippet);
    snippetElement.replaceWith(updatedElement);
  }
}

function cancelEditingSnippet(snippetId) {
  const snippets = getStoredSnippets();
  const snippet = snippets.find((s) => s.id === snippetId);

  if (snippet) {
    const snippetElement = document.querySelector(
      `.library-item[data-id="${snippetId}"]`,
    );
    const updatedElement = createSnippetElement(snippet);
    snippetElement.replaceWith(updatedElement);
  }
}

function deleteSnippet(snippetId) {
  // Themed confirm replaces the blocking native dialog per the
  // agent/coding guidelines banner above `moveSnippetToFolder`.
  showConfirmDialog("Are you sure you want to delete this snippet?", {
    title: "Delete snippet",
    confirmLabel: "Delete",
  }).then((ok) => {
    if (!ok) return;
    let snippets = getStoredSnippets();
    snippets = snippets.filter((s) => s.id !== snippetId);
    saveSnippets(snippets);
    renderSnippets(snippets);
  });
}

function addNewSnippet() {
  const snippets = getStoredSnippets();
  const newId = `snippet-${Date.now()}`;

  // Add to current folder (or general if 'all')
  const folder =
    currentSnippetFolder === "all" ? "general" : currentSnippetFolder;

  const newSnippet = {
    id: newId,
    content: "New snippet",
    folder: folder,
  };

  snippets.push(newSnippet);
  saveSnippets(snippets);

  // Re-render to show in correct place
  renderSnippets(snippets);

  startEditingSnippet(newId);
}

function moveSnippetsToFolder() {
  const snippets = getStoredSnippets();
  const targetPath = getStoredPath("text");

  if (snippets.length === 0) {
    alert("No snippets to move!");
    return;
  }

  console.log(
    `Simulating move of ${snippets.length} snippets to folder: ${targetPath}`,
  );

  snippets.forEach((snippet, index) => {
    const filename = `snippet_${index + 1}.txt`;
    const blob = new Blob([snippet.content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    setTimeout(() => {
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, index * 100);
  });
}

// ==========================================
// ENIGMA VAULT MODULE (Encrypted Storage)
// ==========================================

// Master password stored as hash in localStorage
const ENIGMA_PASSWORD_KEY = "enigma-master-hash";
const ENIGMA_DECRYPT_DURATION_OLD = 30000; // 30 seconds

// Check if a master password has been set
function hasEnigmaPassword() {
  return !!localStorage.getItem(ENIGMA_PASSWORD_KEY);
}

// Simple hash for password verification (not cryptographically secure, but sufficient for local use)
function hashPassword(password) {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return "enigma_" + Math.abs(hash).toString(36) + "_" + password.length;
}

// Verify password against stored hash
function verifyEnigmaPassword(password) {
  const storedHash = localStorage.getItem(ENIGMA_PASSWORD_KEY);
  if (!storedHash) return false;
  return storedHash === hashPassword(password);
}

// Set new master password
function setEnigmaPassword(password) {
  const hash = hashPassword(password);
  localStorage.setItem(ENIGMA_PASSWORD_KEY, hash);
}

// Show the Enigma password modal
function showEnigmaPasswordModal() {
  const modal = document.getElementById("enigmaPasswordModal");
  const setupPanel = document.getElementById("enigmaSetupPanel");
  const passwordInput = document.getElementById("enigmaMasterPassword");
  const newPasswordInput = document.getElementById("enigmaNewPassword");
  const confirmPasswordInput = document.getElementById("enigmaConfirmPassword");

  if (!modal) return;

  // Check if first time setup needed
  const isFirstTime = !hasEnigmaPassword();

  if (isFirstTime) {
    // Show setup panel, hide unlock input
    setupPanel.style.display = "block";
    passwordInput.style.display = "none";
    document.getElementById("enigmaUnlockBtn").style.display = "none";
    modal.querySelector("p").textContent =
      "Create a master password to protect your snippets";
  } else {
    // Show unlock input, hide setup panel
    setupPanel.style.display = "none";
    passwordInput.style.display = "block";
    document.getElementById("enigmaUnlockBtn").style.display = "block";
    modal.querySelector("p").textContent = "Enter password to unlock";

    // Never restore a plaintext vault password from browser storage.
    localStorage.removeItem("enigma-remember-pwd");
  }

  // Show modal with flex
  modal.style.display = "flex";

  // Focus appropriate input
  setTimeout(() => {
    if (isFirstTime) {
      newPasswordInput?.focus();
    } else {
      passwordInput?.focus();
    }
  }, 100);
}

// Hide the Enigma password modal
function hideEnigmaPasswordModal() {
  const modal = document.getElementById("enigmaPasswordModal");
  if (modal) {
    modal.style.display = "none";
    // Clear inputs
    const passwordInput = document.getElementById("enigmaMasterPassword");
    const newPasswordInput = document.getElementById("enigmaNewPassword");
    const confirmPasswordInput = document.getElementById(
      "enigmaConfirmPassword",
    );
    if (passwordInput) passwordInput.value = "";
    if (newPasswordInput) newPasswordInput.value = "";
    if (confirmPasswordInput) confirmPasswordInput.value = "";
  }
}

// Unlock vault with password (30-second decrypt)
function unlockEnigmaWithPassword(password) {
  if (!verifyEnigmaPassword(password)) {
    showToast("❌ Wrong password!", "error");
    const passwordInput = document.getElementById("enigmaMasterPassword");
    if (passwordInput) {
      passwordInput.style.animation = "none";
      passwordInput.offsetHeight;
      passwordInput.style.animation = "shake 0.3s ease";
      passwordInput.value = "";
      passwordInput.focus();
    }
    return false;
  }

  // Unlock for 30 seconds
  enigmaIsDecrypted = true;
  enigmaCountdownSeconds = 30;
  hideEnigmaPasswordModal();

  // Re-render snippets to show decrypted content
  const snippets = getStoredSnippets();
  renderSnippets(snippets);

  showToast("🔓 Unlocked for 30s", "success");

  // Start countdown display
  if (enigmaCountdownInterval) clearInterval(enigmaCountdownInterval);
  enigmaCountdownInterval = setInterval(() => {
    enigmaCountdownSeconds--;
    updateEnigmaCountdown();
    if (enigmaCountdownSeconds <= 0) {
      clearInterval(enigmaCountdownInterval);
    }
  }, 1000);

  // Auto-lock after 30 seconds
  if (enigmaDecryptTimer) clearTimeout(enigmaDecryptTimer);
  enigmaDecryptTimer = setTimeout(() => {
    lockEnigmaVault();
    showToast("🔒 Locked", "info");
  }, ENIGMA_DECRYPT_DURATION);

  return true;
}

// Set up first-time password
function setupEnigmaFirstPassword(password, confirmPassword) {
  if (password.length < 4) {
    showToast("Password must be at least 4 characters", "error");
    return false;
  }

  if (password !== confirmPassword) {
    showToast("Passwords do not match!", "error");
    return false;
  }

  setEnigmaPassword(password);

  // Passwords are session-only; remove values saved by older releases.
  localStorage.removeItem("enigma-remember-pwd");

  hideEnigmaPasswordModal();
  showToast(
    "🔐 Master password set! Your snippets are now protected.",
    "success",
  );

  // Re-render snippets (now encrypted)
  const snippets = getStoredSnippets();
  renderSnippets(snippets);

  return true;
}

// ============================================================
// UNIFIED CLIPBOARD VAULT - AES-256-GCM Encryption System
// ============================================================

const ClipboardVault = {
  VAULT_KEY: "smdeltart-clipboard-vault",
  ADMIN_KEY: "smdeltart-vault-admin",

  // State
  isUnlocked: false,
  masterKey: null,
  currentPassword: null, // Store current password for asset encryption/decryption
  unlockTimeout: null,
  autoLockMs: 30 * 1000,

  // Get admin password (stored obfuscated or default)
  getAdminPassword() {
    const stored = localStorage.getItem(this.ADMIN_KEY);
    if (stored) {
      try {
        return atob(stored);
      } catch {
        return null;
      }
    }
    // Default (obfuscated)
    return atob("c21kZWx0YXJ0LmNvbQ==");
  },

  // Set new admin password
  setAdminPassword(newPwd) {
    if (!newPwd || newPwd.length < 6) return false;
    localStorage.setItem(this.ADMIN_KEY, btoa(newPwd));
    return true;
  },

  // Check if vault exists (either AES vault OR enigma password)
  hasVault() {
    return (
      !!localStorage.getItem(this.VAULT_KEY) ||
      !!localStorage.getItem("enigma-master-hash")
    );
  },

  // Check if password is admin
  isAdminPassword(password) {
    return password === this.getAdminPassword();
  },

  // Derive CryptoKey from password using PBKDF2
  async deriveKey(password, salt) {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  },

  // Encrypt data with AES-256-GCM
  async encrypt(data) {
    if (!this.isUnlocked || !this.masterKey) {
      throw new Error("Vault is locked");
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(data);
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      this.masterKey,
      encoded,
    );
    // Return: iv (12) + encrypted data as base64
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);
    return btoa(String.fromCharCode(...combined));
  },

  // Decrypt data with AES-256-GCM
  async decrypt(encryptedBase64) {
    if (!this.isUnlocked || !this.masterKey) {
      throw new Error("Vault is locked");
    }
    try {
      const combined = Uint8Array.from(atob(encryptedBase64), (c) =>
        c.charCodeAt(0),
      );
      const iv = combined.slice(0, 12);
      const data = combined.slice(12);
      const decrypted = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        this.masterKey,
        data,
      );
      return new TextDecoder().decode(decrypted);
    } catch (e) {
      console.error("Decrypt failed:", e);
      throw new Error("Decryption failed - wrong password?");
    }
  },

  // Create new vault with password
  async createVault(password) {
    // ALSO set enigma password for unified encryption (XOR-based for assets/snippets)
    setEnigmaPassword(password);

    const salt = crypto.getRandomValues(new Uint8Array(16));
    this.masterKey = await this.deriveKey(password, salt);

    // Store verification data
    const verifyIv = crypto.getRandomValues(new Uint8Array(12));
    const verifyData = new TextEncoder().encode("SMDELTART_VAULT_V1");
    const encryptedVerify = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: verifyIv },
      this.masterKey,
      verifyData,
    );

    const vaultData = {
      version: 1,
      salt: btoa(String.fromCharCode(...salt)),
      verifyIv: btoa(String.fromCharCode(...verifyIv)),
      verify: btoa(String.fromCharCode(...new Uint8Array(encryptedVerify))),
      createdAt: new Date().toISOString(),
    };

    localStorage.setItem(this.VAULT_KEY, JSON.stringify(vaultData));
    this.isUnlocked = true;
    this.startAutoLock();

    console.log("🔐 ClipboardVault: Created unified vault (AES + Enigma)");
    return true;
  },

  // Unlock vault with password
  async unlock(password) {
    // Admin bypass - unlock without verification
    if (this.isAdminPassword(password)) {
      this.isUnlocked = true;
      this.masterKey = null;
      this.currentPassword = password; // Store for asset decryption
      this.startAutoLock();
      console.log("🔓 ClipboardVault: Admin bypass activated");
      return { success: true, isAdmin: true };
    }

    // Try enigma password verification first (unified system)
    if (verifyEnigmaPassword(password)) {
      this.isUnlocked = true;
      this.masterKey = null;
      this.currentPassword = password; // Store for asset encryption/decryption
      this.startAutoLock();
      console.log("🔓 ClipboardVault: Unlocked via enigma password");
      return { success: true, isAdmin: false };
    }

    // Try AES vault if it exists
    const stored = localStorage.getItem(this.VAULT_KEY);
    if (stored) {
      const vaultData = JSON.parse(stored);
      const salt = Uint8Array.from(atob(vaultData.salt), (c) =>
        c.charCodeAt(0),
      );
      const verifyIv = Uint8Array.from(atob(vaultData.verifyIv), (c) =>
        c.charCodeAt(0),
      );
      const encryptedVerify = Uint8Array.from(atob(vaultData.verify), (c) =>
        c.charCodeAt(0),
      );

      this.masterKey = await this.deriveKey(password, salt);

      try {
        const decrypted = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: verifyIv },
          this.masterKey,
          encryptedVerify,
        );
        const text = new TextDecoder().decode(decrypted);
        if (text !== "SMDELTART_VAULT_V1") {
          throw new Error("Invalid vault data");
        }
        this.isUnlocked = true;
        this.currentPassword = password; // Store for asset encryption/decryption
        this.startAutoLock();
        console.log("🔓 ClipboardVault: Unlocked via AES vault");
        return { success: true, isAdmin: false };
      } catch (e) {
        this.masterKey = null;
        // Continue to throw if AES failed
      }
    }

    // No valid password found
    throw new Error("Wrong password");
  },

  // Lock vault
  lock() {
    this.isUnlocked = false;
    this.masterKey = null;
    this.currentPassword = null; // Clear password on lock
    if (this.unlockTimeout) {
      clearTimeout(this.unlockTimeout);
      this.unlockTimeout = null;
    }

    // Also lock enigma state (unified)
    enigmaIsDecrypted = false;
    enigmaCountdownSeconds = 0;
    if (enigmaDecryptTimer) {
      clearTimeout(enigmaDecryptTimer);
      enigmaDecryptTimer = null;
    }
    if (enigmaCountdownInterval) {
      clearInterval(enigmaCountdownInterval);
      enigmaCountdownInterval = null;
    }

    // Re-render snippets to show encrypted content
    if (
      typeof renderSnippets === "function" &&
      typeof getStoredSnippets === "function"
    ) {
      renderSnippets(getStoredSnippets());
    }

    console.log("🔐 ClipboardVault: Locked (unified)");
    this.updateVaultUI();
  },

  // Start auto-lock timer
  startAutoLock() {
    if (this.unlockTimeout) clearTimeout(this.unlockTimeout);
    this.unlockTimeout = setTimeout(() => {
      this.lock();
      showToast("Vault auto-locked", "info");
    }, this.autoLockMs);
  },

  // Delete vault and all encrypted content
  async deleteVaultWithContent() {
    // Remove vault key
    localStorage.removeItem(this.VAULT_KEY);

    // Remove text/snippet encryption keys
    localStorage.removeItem("enigma-master-hash");
    localStorage.removeItem("enigma-vault-hash");

    // Remove encrypted snippets
    const snippets = JSON.parse(localStorage.getItem("textSnippets") || "[]");
    const generalIndex = snippets.findIndex((s) => s.folder === "General");
    if (generalIndex !== -1) {
      // Clear encrypted content from General folder
      snippets[generalIndex].items = [];
      localStorage.setItem("textSnippets", JSON.stringify(snippets));
    }

    // Remove encrypted assets from iconLibrary
    const iconLibrary = JSON.parse(localStorage.getItem("iconLibrary") || "[]");
    const nonEncrypted = iconLibrary.filter((a) => !a.encrypted);
    localStorage.setItem("iconLibrary", JSON.stringify(nonEncrypted));

    // Also remove from custom-icon-images storage
    const customIcons = JSON.parse(
      localStorage.getItem("custom-icon-images") || "[]",
    );
    const nonEncryptedCustom = customIcons.filter((a) => !a.encrypted);
    localStorage.setItem(
      "custom-icon-images",
      JSON.stringify(nonEncryptedCustom),
    );

    // Clear vault secrets
    localStorage.removeItem("enigma-vault-secrets");

    this.lock();
    console.log("🗑️ ClipboardVault: Deleted vault and encrypted content");

    return {
      snippetsRemoved: true,
      assetsRemoved:
        iconLibrary.length -
        nonEncrypted.length +
        (customIcons.length - nonEncryptedCustom.length),
    };
  },

  // Update vault button UI
  updateVaultUI() {
    const vaultBtn = document.getElementById("enigmaFakeItem");
    if (vaultBtn) {
      const lockIcon = vaultBtn.querySelector(".enigma-vault-btn");
      if (lockIcon) {
        if (this.isUnlocked) {
          lockIcon.style.background = "#4ade80"; // Green when unlocked
          lockIcon.innerHTML = "🔓";
        } else {
          lockIcon.style.background = "#ef4444"; // Red when locked
          lockIcon.innerHTML = "🔐";
        }
      }
    }
  },

  // Show unified vault popup
  showVaultPopup(options = {}) {
    const existingModal = document.getElementById("clipboardVaultModal");
    if (existingModal) {
      existingModal.remove();
      return;
    }

    const modal = document.createElement("div");
    modal.id = "clipboardVaultModal";
    modal.style.cssText =
      "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.6); z-index: 100000; align-items: center; justify-content: center;";

    const hasVault = this.hasVault();
    const isUnlocked = this.isUnlocked;
    const title =
      options.title ||
      (hasVault
        ? isUnlocked
          ? "🔓 Vault Unlocked"
          : "🔐 Unlock Vault"
        : "🔐 Create Vault");
    const subtitle =
      options.subtitle ||
      (isUnlocked
        ? "Vault is open - auto-locks in 30s"
        : hasVault
          ? "Enter password to unlock"
          : "Set a master password");

    let contentHTML = "";

    if (isUnlocked) {
      // UNLOCKED - Show management options
      contentHTML = `
                <p style="color: #4ade80; font-size: 10px; margin: 0 0 12px 0;">✓ Unlocked - Content decrypted</p>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <button id="vaultLockBtn" style="width: 100%; padding: 8px; background: linear-gradient(135deg, #f59e0b, #d97706); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">
                        🔒 Lock Now
                    </button>
                    <button id="vaultDeleteBtn" style="width: 100%; padding: 6px; background: transparent; color: #ef4444; border: 1px solid #ef4444; border-radius: 6px; cursor: pointer; font-size: 10px;">
                        🗑️ Delete Vault
                    </button>
                </div>
            `;
    } else if (hasVault) {
      // LOCKED - Show unlock form
      contentHTML = `
                <p style="color: var(--text-muted, #888); font-size: 10px; margin: 0 0 12px 0;">${subtitle}</p>
                <input type="password" id="vaultPasswordInput" placeholder="Password" 
                    style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 10px; box-sizing: border-box;" autocomplete="current-password">
                <div style="display: flex; gap: 6px;">
                    <button id="vaultUnlockBtn" style="flex: 1; padding: 8px; background: var(--primary-color, #6366f1); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">Unlock</button>
                    <button id="vaultCancelBtn" style="padding: 8px 12px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #333); border-radius: 6px; cursor: pointer; font-size: 11px;">×</button>
                </div>
                <div style="border-top: 1px solid var(--border-color, #333); padding-top: 10px; margin-top: 10px;">
                    <p style="color: var(--text-muted, #888); font-size: 9px; margin: 0 0 6px 0;">Forgot password?</p>
                    <button id="vaultDeleteBtn" style="width: 100%; padding: 6px; background: transparent; color: #ef4444; border: 1px solid #ef4444; border-radius: 6px; cursor: pointer; font-size: 10px;">
                        🗑️ Delete Vault
                    </button>
                </div>
            `;
    } else {
      // NO VAULT - Show create form
      contentHTML = `
                <p style="color: var(--text-muted, #888); font-size: 10px; margin: 0 0 12px 0;">${subtitle}</p>
                <input type="password" id="vaultNewPassword" placeholder="New password" 
                    style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 8px; box-sizing: border-box;" autocomplete="new-password">
                <input type="password" id="vaultConfirmPassword" placeholder="Confirm password" 
                    style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 10px; box-sizing: border-box;" autocomplete="new-password">
                <div style="display: flex; gap: 6px;">
                    <button id="vaultCreateBtn" style="flex: 1; padding: 8px; background: var(--primary-color, #6366f1); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">Create Vault</button>
                    <button id="vaultCancelBtn" style="padding: 8px 12px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #333); border-radius: 6px; cursor: pointer; font-size: 11px;">×</button>
                </div>
                <p style="color: #f87171; font-size: 9px; margin-top: 10px; line-height: 1.4;">
                    ⚠️ Remember this password! If lost, all encrypted content will be deleted.
                </p>
            `;
    }

    modal.innerHTML = `
            <div style="background: var(--card-bg, #1a1a2e); border: 1px solid var(--border-color, #333); border-radius: 8px; padding: 16px; max-width: 280px; width: 90%;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                    <span style="font-size: 16px;">${isUnlocked ? "🔓" : "🔐"}</span>
                    <span style="color: var(--text-color, #e0e0e0); font-size: 13px; font-weight: 500;">${options.headerTitle || "Clipboard Vault"}</span>
                </div>
                ${contentHTML}
            </div>
        `;

    document.body.appendChild(modal);

    // Event handlers
    const close = () => modal.remove();
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    const cancelBtn = modal.querySelector("#vaultCancelBtn");
    cancelBtn?.addEventListener("click", close);

    // Unlock handler
    const unlockBtn = modal.querySelector("#vaultUnlockBtn");
    const passwordInput = modal.querySelector("#vaultPasswordInput");

    const doUnlock = async () => {
      const password = passwordInput?.value;
      if (!password) {
        showToast("Enter password", "warning");
        passwordInput?.focus();
        return;
      }

      try {
        const result = await this.unlock(password);
        this.updateVaultUI();

        // Sync enigma state with vault (unified locking)
        enigmaIsDecrypted = true;
        enigmaCountdownSeconds = 30;

        // Re-render snippets to show decrypted content
        if (
          typeof renderSnippets === "function" &&
          typeof getStoredSnippets === "function"
        ) {
          renderSnippets(getStoredSnippets());
        }

        if (result.isAdmin) {
          showToast("🔑 Admin access granted", "success");
          close();
          // Show admin panel for management
          this.showAdminPanel(options.context);
        } else {
          showToast("🔓 Vault unlocked", "success");
          close();
          // Execute callback if provided
          if (options.onUnlock) options.onUnlock();
        }
      } catch (e) {
        showToast("Wrong password", "error");
        passwordInput.value = "";
        passwordInput?.focus();
      }
    };

    unlockBtn?.addEventListener("click", doUnlock);
    passwordInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") doUnlock();
    });
    passwordInput?.focus();

    // Create handler
    const createBtn = modal.querySelector("#vaultCreateBtn");
    const newPwdInput = modal.querySelector("#vaultNewPassword");
    const confirmPwdInput = modal.querySelector("#vaultConfirmPassword");

    createBtn?.addEventListener("click", async () => {
      const newPwd = newPwdInput?.value;
      const confirmPwd = confirmPwdInput?.value;

      if (!newPwd || newPwd.length < 4) {
        showToast("Password must be at least 4 characters", "warning");
        newPwdInput?.focus();
        return;
      }

      if (newPwd !== confirmPwd) {
        showToast("Passwords do not match", "error");
        confirmPwdInput.value = "";
        confirmPwdInput?.focus();
        return;
      }

      await this.createVault(newPwd);
      this.updateVaultUI();
      showToast("🔐 Vault created", "success");
      close();
      if (options.onUnlock) options.onUnlock();
    });

    // Lock handler
    const lockBtn = modal.querySelector("#vaultLockBtn");
    lockBtn?.addEventListener("click", () => {
      this.lock();
      showToast("🔒 Vault locked", "info");
      close();
    });

    // Delete handler
    const deleteBtn = modal.querySelector("#vaultDeleteBtn");
    deleteBtn?.addEventListener("click", () => {
      this.showDeleteConfirmation();
      close();
    });
  },

  // Show delete confirmation
  showDeleteConfirmation() {
    const modal = document.createElement("div");
    modal.id = "vaultDeleteConfirmModal";
    modal.style.cssText =
      "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); z-index: 100001; align-items: center; justify-content: center;";

    modal.innerHTML = `
            <div style="background: var(--card-bg, #1a1a2e); border: 2px solid #ef4444; border-radius: 8px; padding: 16px; max-width: 300px; width: 90%;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                    <span style="font-size: 20px;">⚠️</span>
                    <span style="color: #ef4444; font-size: 14px; font-weight: 600;">Delete Vault?</span>
                </div>
                <p style="color: #f87171; font-size: 11px; margin: 0 0 16px 0; line-height: 1.5;">
                    <strong>This will permanently delete:</strong><br>
                    • All encrypted text snippets<br>
                    • All encrypted assets<br>
                    • Your vault password<br><br>
                    <em>This action cannot be undone!</em>
                </p>
                <div style="display: flex; gap: 8px;">
                    <button id="confirmDeleteBtn" style="flex: 1; padding: 10px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600;">
                        🗑️ Delete Everything
                    </button>
                    <button id="cancelDeleteBtn" style="padding: 10px 16px; background: var(--card-bg, #2a2a4e); color: var(--text-color, #ccc); border: 1px solid var(--border-color, #444); border-radius: 6px; cursor: pointer; font-size: 12px;">
                        Cancel
                    </button>
                </div>
            </div>
        `;

    document.body.appendChild(modal);

    modal
      .querySelector("#cancelDeleteBtn")
      ?.addEventListener("click", () => modal.remove());
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });

    modal
      .querySelector("#confirmDeleteBtn")
      ?.addEventListener("click", async () => {
        const result = await this.deleteVaultWithContent();
        modal.remove();
        showToast(
          `🗑️ Vault deleted (${result.assetsRemoved} encrypted assets removed)`,
          "warning",
        );

        // Refresh UI
        if (typeof loadLibraryFromStorage === "function")
          loadLibraryFromStorage();
        if (typeof renderSnippets === "function")
          renderSnippets(getStoredSnippets());
        this.updateVaultUI();
      });
  },

  // Show admin panel for managing encrypted content
  showAdminPanel(context) {
    const modal = document.createElement("div");
    modal.id = "adminPanelModal";
    modal.style.cssText =
      "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); z-index: 100001; align-items: center; justify-content: center;";

    modal.innerHTML = `
            <div style="background: var(--card-bg, #1a1a2e); border: 2px solid #f59e0b; border-radius: 8px; padding: 16px; max-width: 320px; width: 90%;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                    <span style="font-size: 18px;">🔑</span>
                    <span style="color: #f59e0b; font-size: 14px; font-weight: 600;">Admin Access</span>
                </div>
                <p style="color: var(--text-muted, #888); font-size: 10px; margin: 0 0 16px 0;">
                    You have admin access. Choose an action:
                </p>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <button id="adminViewBtn" style="width: 100%; padding: 10px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">
                        👁️ View Encrypted Content (Bypass)
                    </button>
                    <button id="adminRemoveEncryptionBtn" style="width: 100%; padding: 10px; background: linear-gradient(135deg, #f59e0b, #d97706); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">
                        🔓 Remove All Encryption
                    </button>
                    <button id="adminDeleteBtn" style="width: 100%; padding: 10px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">
                        🗑️ Delete Vault & Content
                    </button>
                    <button id="adminCancelBtn" style="width: 100%; padding: 8px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #444); border-radius: 6px; cursor: pointer; font-size: 11px;">
                        Cancel
                    </button>
                </div>
            </div>
        `;

    document.body.appendChild(modal);

    const close = () => {
      modal.remove();
      this.lock();
    };
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    modal.querySelector("#adminCancelBtn")?.addEventListener("click", close);

    // View bypass - just close and let them view
    modal.querySelector("#adminViewBtn")?.addEventListener("click", () => {
      modal.remove();
      showToast("👁️ Admin view mode - encryption bypassed", "success");
      if (context === "asset" && typeof showAssetPreviewModal === "function") {
      }
    });

    // Remove encryption from ALL content (assets + text/snippets)
    modal
      .querySelector("#adminRemoveEncryptionBtn")
      ?.addEventListener("click", async () => {
        if (
          !confirm(
            "Remove ALL encryption?\n\n• Asset encryption will be removed (images restored)\n• Text/snippet vault password will be cleared\n• Content becomes publicly visible\n\nContinue?",
          )
        )
          return;

        // 1. Remove encryption from assets (iconLibrary) - restore original images
        const iconLibrary = JSON.parse(
          localStorage.getItem("iconLibrary") || "[]",
        );
        let assetCount = 0;
        iconLibrary.forEach((asset) => {
          if (asset.encrypted) {
            asset.encrypted = false;
            delete asset.encryptedContent; // Remove encrypted data
            delete asset.placeholderSeed; // Remove placeholder seed
            // Restore dataUrl from originalDataUrl if available
            if (asset.originalDataUrl) {
              asset.dataUrl = asset.originalDataUrl;
            }
            assetCount++;
          }
        });
        localStorage.setItem("iconLibrary", JSON.stringify(iconLibrary));

        // Also update custom-icon-images storage
        const customIcons = JSON.parse(
          localStorage.getItem("custom-icon-images") || "[]",
        );
        customIcons.forEach((icon) => {
          if (icon.encrypted) {
            icon.encrypted = false;
            delete icon.encryptedContent;
            delete icon.placeholderSeed;
            // Restore dataUrl from originalDataUrl if available
            if (icon.originalDataUrl) {
              icon.dataUrl = icon.originalDataUrl;
            }
          }
        });
        localStorage.setItem("custom-icon-images", JSON.stringify(customIcons));

        // 2. Remove text/snippet encryption (Enigma vault)
        localStorage.removeItem("enigma-master-hash");
        localStorage.removeItem("enigma-vault-secrets");
        localStorage.removeItem("enigma-vault-hash");
        localStorage.removeItem(this.VAULT_KEY); // smdeltart-clipboard-vault

        // 3. Reset Enigma state
        enigmaIsDecrypted = false;
        enigmaCountdownSeconds = 0;
        if (enigmaDecryptTimer) clearTimeout(enigmaDecryptTimer);
        if (enigmaCountdownInterval) clearInterval(enigmaCountdownInterval);

        modal.remove();
        showToast(
          `🔓 All encryption removed (${assetCount} assets restored + text vault cleared)`,
          "warning",
        );

        // Refresh UI - reload icons to show original images
        if (typeof loadStoredIcons === "function") loadStoredIcons();
        if (typeof loadLibraryFromStorage === "function")
          loadLibraryFromStorage();
        if (typeof renderSnippets === "function")
          renderSnippets(getStoredSnippets());
        this.lock();
      });

    // Delete everything
    modal.querySelector("#adminDeleteBtn")?.addEventListener("click", () => {
      modal.remove();
      this.showDeleteConfirmation();
    });
  },

  // Show change admin password popup
  showChangeAdminPasswordPopup() {
    const modal = document.createElement("div");
    modal.id = "changeAdminPwdModal";
    modal.style.cssText =
      "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); z-index: 100002; align-items: center; justify-content: center;";

    modal.innerHTML = `
            <div style="background: var(--card-bg, #1a1a2e); border: 2px solid #6366f1; border-radius: 8px; padding: 16px; max-width: 300px; width: 90%;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                    <span style="font-size: 18px;">🔐</span>
                    <span style="color: #6366f1; font-size: 14px; font-weight: 600;">Change Admin Password</span>
                </div>
                <p style="color: var(--text-muted, #888); font-size: 10px; margin: 0 0 12px 0;">
                    Set a new admin password (min 6 characters)
                </p>
                <input type="password" id="newAdminPwd" placeholder="New admin password" 
                    style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 8px; box-sizing: border-box;">
                <input type="password" id="confirmAdminPwd" placeholder="Confirm password" 
                    style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 12px; box-sizing: border-box;">
                <div style="display: flex; gap: 8px;">
                    <button id="saveAdminPwdBtn" style="flex: 1; padding: 10px; background: #6366f1; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">
                        💾 Save
                    </button>
                    <button id="cancelAdminPwdBtn" style="padding: 10px 16px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #444); border-radius: 6px; cursor: pointer; font-size: 11px;">
                        Cancel
                    </button>
                </div>
            </div>
        `;

    document.body.appendChild(modal);

    const newPwdInput = modal.querySelector("#newAdminPwd");
    const confirmPwdInput = modal.querySelector("#confirmAdminPwd");

    newPwdInput?.focus();

    modal
      .querySelector("#cancelAdminPwdBtn")
      ?.addEventListener("click", () => modal.remove());
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });

    modal.querySelector("#saveAdminPwdBtn")?.addEventListener("click", () => {
      const newPwd = newPwdInput?.value;
      const confirmPwd = confirmPwdInput?.value;

      if (!newPwd || newPwd.length < 6) {
        showToast("Password must be at least 6 characters", "error");
        newPwdInput?.focus();
        return;
      }

      if (newPwd !== confirmPwd) {
        showToast("Passwords do not match", "error");
        confirmPwdInput.value = "";
        confirmPwdInput?.focus();
        return;
      }

      if (this.setAdminPassword(newPwd)) {
        modal.remove();
        showToast("🔐 Admin password changed", "success");
      } else {
        showToast("Failed to save password", "error");
      }
    });
  },
};

// Make globally available
window.ClipboardVault = ClipboardVault;

// Legacy compatibility variables
let enigmaUnlocked = false;
let enigmaAutoLockTimer = null;
const ENIGMA_UNLOCK_KEY = "enigma";
const ENIGMA_AUTO_LOCK_MS = 5 * 60 * 1000;

// Simple encryption for vault (XOR-based with key derivation)
function enigmaEncrypt(text, key) {
  const keyBytes = new TextEncoder().encode(key);
  const textBytes = new TextEncoder().encode(text);
  const encrypted = new Uint8Array(textBytes.length);

  for (let i = 0; i < textBytes.length; i++) {
    encrypted[i] = textBytes[i] ^ keyBytes[i % keyBytes.length];
  }

  return btoa(String.fromCharCode(...encrypted));
}

function enigmaDecrypt(encryptedBase64, key) {
  try {
    const keyBytes = new TextEncoder().encode(key);
    const encrypted = Uint8Array.from(atob(encryptedBase64), (c) =>
      c.charCodeAt(0),
    );
    const decrypted = new Uint8Array(encrypted.length);

    for (let i = 0; i < encrypted.length; i++) {
      decrypted[i] = encrypted[i] ^ keyBytes[i % keyBytes.length];
    }

    return new TextDecoder().decode(decrypted);
  } catch (e) {
    return null;
  }
}

// Get vault secrets from localStorage (encrypted)
function getEnigmaSecrets() {
  const stored = localStorage.getItem("enigma-vault-secrets");
  return stored ? JSON.parse(stored) : [];
}

function saveEnigmaSecrets(secrets) {
  localStorage.setItem("enigma-vault-secrets", JSON.stringify(secrets));
}

// Setup Enigma vault (both new password modal and legacy vault)
function setupEnigmaVault() {
  // === NEW PASSWORD MODAL SETUP ===
  const unlockBtn = document.getElementById("enigmaUnlockBtn");
  const cancelBtn = document.getElementById("enigmaCancelBtn");
  const setPasswordBtn = document.getElementById("enigmaSetPasswordBtn");
  const masterPasswordInput = document.getElementById("enigmaMasterPassword");

  // Unlock button
  unlockBtn?.addEventListener("click", () => {
    const password = masterPasswordInput?.value || "";
    if (password) {
      unlockEnigmaWithPassword(password);
    } else {
      showToast("Please enter your password", "warning");
      masterPasswordInput?.focus();
    }
  });

  // Enter key to unlock
  masterPasswordInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      unlockBtn?.click();
    }
  });

  // Cancel button
  cancelBtn?.addEventListener("click", hideEnigmaPasswordModal);

  // Click outside modal to close
  const modal = document.getElementById("enigmaPasswordModal");
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) {
      hideEnigmaPasswordModal();
    }
  });

  // Set password button (first time setup)
  setPasswordBtn?.addEventListener("click", () => {
    const newPassword =
      document.getElementById("enigmaNewPassword")?.value || "";
    const confirmPassword =
      document.getElementById("enigmaConfirmPassword")?.value || "";
    setupEnigmaFirstPassword(newPassword, confirmPassword);
  });

  // Enter key on confirm password to submit
  document
    .getElementById("enigmaConfirmPassword")
    ?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        setPasswordBtn?.click();
      }
    });

  // Delete vault button (password recovery)
  const deleteVaultBtn = document.getElementById("enigmaDeleteVaultBtn");
  deleteVaultBtn?.addEventListener("click", () => {
    if (
      confirm(
        "⚠️ Delete Enigma Vault?\n\nAll encrypted snippets will be LOST.\nYou can create a new vault after.",
      )
    ) {
      deleteEnigmaVault();
    }
  });

  // Add shake animation style if not exists
  if (!document.getElementById("enigma-shake-style")) {
    const style = document.createElement("style");
    style.id = "enigma-shake-style";
    style.textContent = `
            @keyframes shake {
                0%, 100% { transform: translateX(0); }
                25% { transform: translateX(-5px); }
                75% { transform: translateX(5px); }
            }
        `;
    document.head.appendChild(style);
  }

  // === LEGACY VAULT SETUP (for old secret vault feature) ===
  const keyInput = document.getElementById("enigmaKeyInput");
  const vault = document.getElementById("enigmaVault");
  const lockBtn = document.getElementById("enigmaLockBtn");
  const addBtn = document.getElementById("enigmaAddBtn");

  if (!keyInput || !vault) return;

  // Listen for legacy key input
  keyInput.addEventListener("keydown", async (e) => {
    if (e.key === "Enter") {
      const key = keyInput.value.toLowerCase().trim();

      if (key === ENIGMA_UNLOCK_KEY) {
        await unlockEnigmaVault();
      } else if (key.length > 0) {
        // Wrong key - subtle shake
        keyInput.style.animation = "none";
        keyInput.offsetHeight; // Trigger reflow
        keyInput.style.animation = "shake 0.3s ease";
        keyInput.value = "";
      }
    }
  });

  // Lock button
  lockBtn?.addEventListener("click", lockEnigmaVault);

  // Add secret button
  addBtn?.addEventListener("click", addEnigmaSecret);
}

async function unlockEnigmaVault() {
  const keyInput = document.getElementById("enigmaKeyInput");
  const vault = document.getElementById("enigmaVault");

  // Try browser credential API for biometric/password manager
  let useCredentialAPI = false;

  if (window.PublicKeyCredential && navigator.credentials) {
    try {
      // Check if platform authenticator is available (fingerprint, face ID)
      const available =
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (available) {
        useCredentialAPI = confirm(
          "🔐 Use biometric authentication (fingerprint/Face ID)?",
        );
      }
    } catch (e) {
      console.log("Biometric not available:", e);
    }
  }

  if (useCredentialAPI) {
    try {
      // Simple credential check - just verify user is present
      const credential = await navigator.credentials
        .get({
          password: true,
          mediation: "required",
        })
        .catch(() => null);

      if (!credential) {
        // Fallback: Ask browser to verify identity
        showToast("Biometric verification... (simulated)", "info");
        await new Promise((r) => setTimeout(r, 1000));
      }
    } catch (e) {
      console.log("Credential API error:", e);
    }
  }

  // Unlock vault
  enigmaUnlocked = true;
  keyInput.value = "";
  keyInput.placeholder = "🔓";
  vault.style.display = "block";

  // Render secrets
  renderEnigmaSecrets();

  // Start auto-lock timer
  resetEnigmaAutoLock();

  showToast("🔓 Enigma Vault unlocked", "success");
}

function lockEnigmaVault() {
  // New password-based lock (works with snippet encryption)
  enigmaIsDecrypted = false;
  enigmaCountdownSeconds = 0;

  // Clear the decrypt timer
  if (enigmaDecryptTimer) {
    clearTimeout(enigmaDecryptTimer);
    enigmaDecryptTimer = null;
  }

  // Clear countdown interval
  if (enigmaCountdownInterval) {
    clearInterval(enigmaCountdownInterval);
    enigmaCountdownInterval = null;
  }

  // Re-render snippets to show encrypted content
  const snippets = getStoredSnippets();
  renderSnippets(snippets);

  // Legacy vault handling
  const keyInput = document.getElementById("enigmaKeyInput");
  const vault = document.getElementById("enigmaVault");

  enigmaUnlocked = false;
  if (keyInput) keyInput.placeholder = "•••";
  if (vault) vault.style.display = "none";

  // Clear legacy auto-lock timer
  if (enigmaAutoLockTimer) {
    clearTimeout(enigmaAutoLockTimer);
    enigmaAutoLockTimer = null;
  }
}

function resetEnigmaAutoLock() {
  if (enigmaAutoLockTimer) {
    clearTimeout(enigmaAutoLockTimer);
  }

  enigmaAutoLockTimer = setTimeout(() => {
    if (enigmaUnlocked) {
      lockEnigmaVault();
      showToast("🔒 Vault auto-locked (5 min timeout)", "warning");
    }
  }, ENIGMA_AUTO_LOCK_MS);
}

// Delete Enigma vault completely (password recovery)
function deleteEnigmaVault() {
  // Lock vault first
  lockEnigmaVault();

  // Delete vault data
  localStorage.removeItem("enigma-vault-secrets");
  localStorage.removeItem("enigma-vault-hash");
  localStorage.removeItem("enigma-master-hash");

  // Reset state
  enigmaUnlocked = false;
  enigmaIsDecrypted = false;
  enigmaMasterKeyHash = null;

  // Close modal
  hideEnigmaPasswordModal();

  // Re-render to show setup view
  const snippets = getStoredSnippets();
  renderSnippets(snippets);

  showToast(
    "🗑️ Enigma Vault deleted. Create new vault to encrypt snippets.",
    "warning",
  );
  console.log("🗑️ Enigma vault deleted - user can create new vault");
}

function renderEnigmaSecrets() {
  const content = document.getElementById("enigmaContent");
  if (!content) return;

  const secrets = getEnigmaSecrets();

  if (secrets.length === 0) {
    content.innerHTML = `
            <div style="text-align: center; padding: 20px; color: #888; font-size: 11px;">
                <div style="font-size: 24px; margin-bottom: 8px;">🔐</div>
                <div>Your secure vault is empty</div>
                <div style="margin-top: 4px; font-size: 10px;">Click ➕ to add encrypted content</div>
            </div>
        `;
    return;
  }

  content.innerHTML = "";

  secrets.forEach((secret, index) => {
    const item = document.createElement("div");
    item.className = "enigma-item";

    // Decrypt label for display (content stays encrypted until revealed)
    const label = secret.label || `Secret ${index + 1}`;
    const preview = "•".repeat(
      Math.min(secret.encryptedContent?.length || 8, 12),
    );

    item.innerHTML = `
            <div style="display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0;">
                <span style="font-size: 14px;">${secret.icon || "🔑"}</span>
                <div style="flex: 1; min-width: 0;">
                    <div style="font-weight: 500; font-size: 11px;">${escapeHtml(label)}</div>
                    <div class="secret-preview">${preview}</div>
                </div>
            </div>
            <div class="secret-actions">
                <button onclick="revealEnigmaSecret(${index})" title="Reveal">👁️</button>
                <button onclick="copyEnigmaSecret(${index})" title="Copy">📋</button>
                <button onclick="deleteEnigmaSecret(${index})" title="Delete">🗑️</button>
            </div>
        `;

    content.appendChild(item);
  });
}

function addEnigmaSecret() {
  resetEnigmaAutoLock();

  const label = prompt('Secret label (e.g., "API Key", "Password"):');
  if (!label) return;

  const content = prompt("Enter the secret content:");
  if (!content) return;

  const iconChoice = prompt("Choose an icon:", "🔑") || "🔑";

  // Encrypt the content
  const encryptionKey = ENIGMA_UNLOCK_KEY + "-" + Date.now();
  const encryptedContent = enigmaEncrypt(content, encryptionKey);

  const secrets = getEnigmaSecrets();
  secrets.push({
    id: `secret-${Date.now()}`,
    label: label,
    icon: iconChoice,
    encryptedContent: encryptedContent,
    encryptionKey: encryptionKey, // Store key alongside (for demo - in production use better key management)
    createdAt: new Date().toISOString(),
  });

  saveEnigmaSecrets(secrets);
  renderEnigmaSecrets();
  showToast("🔐 Secret added to vault", "success");
}

function revealEnigmaSecret(index) {
  resetEnigmaAutoLock();

  const secrets = getEnigmaSecrets();
  const secret = secrets[index];

  if (!secret) return;

  const decrypted = enigmaDecrypt(
    secret.encryptedContent,
    secret.encryptionKey,
  );

  if (decrypted) {
    // Show in a temporary modal
    const modal = document.createElement("div");
    modal.style.cssText = `
            position: fixed; top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.8); display: flex; align-items: center;
            justify-content: center; z-index: 100000;
        `;
    modal.innerHTML = `
            <div style="background: #1a1a2e; border: 1px solid #e94560; border-radius: 12px; padding: 20px; max-width: 400px; width: 90%;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                    <span style="font-size: 14px; color: #e94560;">${secret.icon || "🔑"} ${escapeHtml(secret.label)}</span>
                    <button onclick="this.closest('div').parentElement.remove()" style="background: none; border: none; color: #888; cursor: pointer; font-size: 18px;">×</button>
                </div>
                <div style="background: #0f3460; padding: 12px; border-radius: 8px; font-family: monospace; word-break: break-all; color: #4ade80; font-size: 13px;">
                    ${escapeHtml(decrypted)}
                </div>
                <div style="margin-top: 10px; text-align: center; font-size: 10px; color: #666;">
                    ⚠️ This will auto-close in 10 seconds
                </div>
            </div>
        `;

    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });

    // Auto-close after 10 seconds
    setTimeout(() => modal.remove(), 10000);
  } else {
    showToast("Failed to decrypt secret", "error");
  }
}

function copyEnigmaSecret(index) {
  resetEnigmaAutoLock();

  const secrets = getEnigmaSecrets();
  const secret = secrets[index];

  if (!secret) return;

  const decrypted = enigmaDecrypt(
    secret.encryptedContent,
    secret.encryptionKey,
  );

  if (decrypted) {
    navigator.clipboard.writeText(decrypted).then(() => {
      showToast("📋 Secret copied to clipboard", "success");

      // Auto-clear clipboard after 30 seconds
      setTimeout(() => {
        navigator.clipboard.writeText("").catch(() => {});
      }, 30000);
    });
  } else {
    showToast("Failed to decrypt secret", "error");
  }
}

function deleteEnigmaSecret(index) {
  resetEnigmaAutoLock();

  if (!confirm("Permanently delete this secret?")) return;

  let secrets = getEnigmaSecrets();
  secrets.splice(index, 1);
  saveEnigmaSecrets(secrets);
  renderEnigmaSecrets();
  showToast("Secret deleted", "info");
}

// ==========================================
// ASSET ENCRYPTION (unified with text snippets password)
// ==========================================

// Toggle asset encryption from preview modal
window.toggleAssetEncryption = function (btn) {
  const modal = btn.closest(".asset-preview-modal");
  const assetId = modal?.querySelector("#assetElementId")?.value;
  const assetElement = document.querySelector(
    `.library-item[data-id="${assetId}"]`,
  );
  if (!assetElement) {
    showToast("Asset not found", "error");
    return;
  }
  if (assetElement.dataset.encrypted === "true") {
    showAssetDecryptModal(assetElement);
    return;
  }
  showToast(
    "New asset encryption is temporarily disabled. Existing encrypted assets can still be unlocked and recovered.",
    "warning",
  );
};

// Show popup to verify vault password before encrypting asset
function showAssetEncryptPopup(element, previewModal) {
  const popup = document.createElement("div");
  popup.id = "assetEncryptPopup";
  popup.style.cssText =
    "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.6); z-index: 100001; align-items: center; justify-content: center;";

  popup.innerHTML = `
        <div style="background: var(--card-bg, #1a1a2e); border: 1px solid var(--border-color, #333); border-radius: 8px; padding: 16px; max-width: 280px; width: 90%;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                <span style="font-size: 16px;">🔐</span>
                <span style="color: var(--text-color, #e0e0e0); font-size: 13px; font-weight: 500;">Encrypt Asset</span>
            </div>
            <p style="color: var(--text-muted, #888); font-size: 10px; margin: 0 0 12px 0;">Enter your vault password to encrypt this asset</p>
            
            <input type="password" id="encryptAssetPwd" placeholder="Vault password" 
                style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 10px; box-sizing: border-box;" autocomplete="current-password">
            
            <div style="display: flex; gap: 6px;">
                <button id="encryptAssetConfirmBtn" style="flex: 1; padding: 8px; background: var(--primary-color, #6366f1); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">🔒 Encrypt</button>
                <button id="encryptAssetCancelBtn" style="padding: 8px 12px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #333); border-radius: 6px; cursor: pointer; font-size: 11px;">×</button>
            </div>
            <p style="color: #f59e0b; font-size: 9px; margin-top: 10px;">Same password as General folder vault</p>
        </div>
    `;

  document.body.appendChild(popup);

  const passwordInput = popup.querySelector("#encryptAssetPwd");
  const confirmBtn = popup.querySelector("#encryptAssetConfirmBtn");
  const cancelBtn = popup.querySelector("#encryptAssetCancelBtn");

  passwordInput.focus();

  const doEncrypt = () => {
    const password = passwordInput.value;
    if (!password) {
      showToast("Enter password", "warning");
      return;
    }

    // Verify against vault password
    if (
      !verifyEnigmaPassword(password) &&
      !ClipboardVault.isAdminPassword(password)
    ) {
      showToast("Wrong vault password", "error");
      passwordInput.value = "";
      passwordInput.focus();
      return;
    }

    popup.remove();
    encryptAssetWithVaultKey(element, previewModal);
  };

  confirmBtn.onclick = doEncrypt;
  cancelBtn.onclick = () => popup.remove();
  passwordInput.onkeydown = (e) => {
    if (e.key === "Enter") doEncrypt();
  };
  popup.onclick = (e) => {
    if (e.target === popup) popup.remove();
  };
}

// Encrypt asset using vault's password (consistent encryption)
function encryptAssetWithVaultKey(element, modal) {
  // Check multiple sources for the URL to encrypt
  let originalUrl = element.dataset.content;

  // If content is empty, try other sources (after decryption, content might be in different places)
  if (!originalUrl || originalUrl.trim() === "") {
    originalUrl = element.dataset.decryptedUrl; // Set during decryption
  }

  // Try storage as last resort
  if (!originalUrl || originalUrl.trim() === "") {
    const iconId = element.dataset.id;
    const icons = getStoredIcons();
    const icon = icons.find((i) => i.id === iconId);
    if (icon) {
      originalUrl = icon.originalDataUrl || icon.dataUrl;
    }
  }

  if (!originalUrl || originalUrl.trim() === "") {
    showToast("No content to encrypt - image data not found", "error");
    return;
  }

  console.log("🔐 Encrypting asset with URL:", originalUrl.substring(0, 60));

  // Store original URL in BOTH storage locations for guaranteed recovery
  const iconId = element.dataset.id;
  let icons = getStoredIcons();
  const iconIndex = icons.findIndex((i) => i.id === iconId);

  if (iconIndex !== -1) {
    // CRITICAL: Keep dataUrl as the original (unencrypted) URL for recovery
    icons[iconIndex].originalDataUrl = originalUrl;
    // Also ensure dataUrl stays as original (we use encryptedContent for encrypted data)
    if (!icons[iconIndex].dataUrl || icons[iconIndex].dataUrl === "") {
      icons[iconIndex].dataUrl = originalUrl;
    }
    saveIcons(icons);
    console.log(
      "💾 Stored original URL for recovery:",
      originalUrl.substring(0, 50),
    );
  }

  // Use the verified password directly for XOR encryption
  // This ensures same password = same decryption works
  const encryptionKey = "smdeltart-asset-" + ClipboardVault.currentPassword;
  const encryptedData = enigmaEncrypt(originalUrl, encryptionKey);

  console.log(
    "🔐 Encrypting asset with key prefix: smdeltart-asset-[password]",
  );

  // Store original URL encrypted
  element.dataset.originalContent = encryptedData;
  element.dataset.encrypted = "true";
  element.dataset.content = ""; // Clear content to prevent accidental copy
  delete element.dataset.decryptedUrl; // Clear decrypted reference
  element.classList.add("encrypted-asset");

  // Generate random placeholder image
  const randomSeed = Math.floor(Math.random() * 1000);
  const placeholderUrl = `https://picsum.photos/seed/${randomSeed}/100/100`;
  element.dataset.placeholderSeed = randomSeed;

  // Generate fake name
  const fakeNames = [
    "asset",
    "image",
    "photo",
    "file",
    "media",
    "item",
    "content",
  ];
  element.dataset.name = `${fakeNames[randomSeed % fakeNames.length]}_${randomSeed}.enc`;

  // Replace preview with placeholder
  const preview = element.querySelector(".library-preview");
  if (preview) {
    preview.innerHTML = `
            <div class="encrypted-asset-placeholder" style="width:100%;height:100%;">
                <img src="${placeholderUrl}" style="width:100%;height:100%;object-fit:cover;" alt="Asset">
            </div>
        `;
  }

  // Save to storage (pass original URL to ensure backup is stored)
  saveIconEncryptionState(
    element.dataset.id,
    true,
    encryptedData,
    randomSeed,
    originalUrl,
  );

  // Update modal display
  if (modal) {
    const previewContent = modal.querySelector(".preview-content");
    if (previewContent) {
      const modalSeed = Math.floor(Math.random() * 1000);
      previewContent.outerHTML = `<div class="preview-content" style="position:relative;min-height:200px;background:var(--card-bg,#1a1a2e);">
                <img src="https://picsum.photos/seed/${modalSeed}/400/300" style="width:100%;height:100%;object-fit:cover;filter:blur(4px) brightness(0.5);" alt="Encrypted">
                <span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:48px;color:#f59e0b;text-shadow:0 0 10px rgba(0,0,0,0.8);">▵</span>
            </div>`;
    }
    const btn = modal.querySelector(".asset-encrypt-btn");
    if (btn) {
      btn.classList.add("encrypted");
      btn.title = "Decrypt Asset";
    }
  }

  showToast("🔒 Asset encrypted with vault password", "success");
}

// Legacy decrypt function - kept for old encrypted assets
function decryptAsset(element, password, modal) {
  const encryptedData = element.dataset.originalContent;

  if (!encryptedData) {
    showToast("No encrypted data found", "error");
    return;
  }

  const decryptedUrl = enigmaDecrypt(encryptedData, password);

  if (
    !decryptedUrl ||
    (!decryptedUrl.startsWith("http") && !decryptedUrl.startsWith("data:"))
  ) {
    showToast("❌ Wrong password", "error");
    return;
  }

  // Restore original content
  element.dataset.content = decryptedUrl;
  element.dataset.encrypted = "false";
  element.classList.remove("encrypted-asset"); // Remove encrypted class
  delete element.dataset.originalContent;
  delete element.dataset.placeholderSeed;

  // Restore preview
  const mediaType = element.dataset.type || "image";
  const preview = element.querySelector(".library-preview");
  if (preview) {
    if (mediaType === "video") {
      preview.innerHTML = `
                <video src="${decryptedUrl}" muted loop preload="metadata" 
                       onmouseenter="this.play()" onmouseleave="this.pause();this.currentTime=0;"
                       style="max-width:100%;max-height:100%;object-fit:contain;">
                </video>
                <div class="video-badge">🎬</div>
            `;
    } else {
      preview.innerHTML = `<img src="${decryptedUrl}" alt="Icon">`;
    }
  }

  // Save to storage
  saveIconEncryptionState(element.dataset.id, false, null);

  // Update modal display
  if (modal) {
    const previewContent = modal.querySelector(".preview-content");
    if (previewContent) {
      if (mediaType === "video") {
        previewContent.outerHTML = `<video src="${decryptedUrl}" class="preview-content" controls autoplay loop muted></video>`;
      } else {
        previewContent.outerHTML = `<img src="${decryptedUrl}" class="preview-content" id="previewImg">`;
      }
    }
    const btn = modal.querySelector(".asset-encrypt-btn");
    if (btn) {
      btn.classList.remove("encrypted");
      btn.title = "Encrypt Asset";
    }
    // Update name field with real name
    const nameInput = modal.querySelector('input[data-field="name"]');
    if (nameInput) {
      nameInput.value = extractFilename(decryptedUrl);
      nameInput.removeAttribute("readonly");
    }
    // Update format field
    const formatSpan = modal.querySelector(
      ".meta-row:nth-child(2) .meta-value",
    );
    if (formatSpan) {
      const urlLower = decryptedUrl.toLowerCase();
      let format = "Unknown";
      if (urlLower.includes(".png")) format = "PNG";
      else if (urlLower.includes(".jpg") || urlLower.includes(".jpeg"))
        format = "JPEG";
      else if (urlLower.includes(".gif")) format = "GIF";
      else if (urlLower.includes(".webp")) format = "WebP";
      else if (decryptedUrl.startsWith("data:image/"))
        format = decryptedUrl
          .split(";")[0]
          .replace("data:image/", "")
          .toUpperCase();
      formatSpan.textContent = format;
    }
  }

  // Restore real name to element
  element.dataset.name = extractFilename(decryptedUrl);

  showToast("▵ Asset decrypted", "success");
}

// Save encryption state to localStorage
function saveIconEncryptionState(
  iconId,
  isEncrypted,
  encryptedData,
  placeholderSeed = null,
  originalUrl = null,
) {
  let icons = getStoredIcons();
  const iconIndex = icons.findIndex((i) => i.id === iconId);

  if (iconIndex !== -1) {
    // CRITICAL: Store original URL if provided (for backup recovery)
    if (originalUrl && originalUrl.trim() !== "") {
      icons[iconIndex].originalDataUrl = originalUrl;
      if (!icons[iconIndex].dataUrl || icons[iconIndex].dataUrl === "") {
        icons[iconIndex].dataUrl = originalUrl;
      }
      console.log(
        "💾 Stored originalDataUrl for backup:",
        originalUrl.substring(0, 50),
      );
    }

    if (isEncrypted) {
      icons[iconIndex].encrypted = true;
      icons[iconIndex].encryptedContent = encryptedData;
      icons[iconIndex].placeholderSeed =
        placeholderSeed || Math.floor(Math.random() * 1000);
      console.log("💾 Saved encrypted state with backups:", {
        hasOriginalDataUrl: !!icons[iconIndex].originalDataUrl,
        hasDataUrl: !!icons[iconIndex].dataUrl,
        originalDataUrl: icons[iconIndex].originalDataUrl?.substring(0, 40),
      });
    } else {
      icons[iconIndex].encrypted = false;
      delete icons[iconIndex].encryptedContent;
      delete icons[iconIndex].placeholderSeed;
      // Keep originalDataUrl for future reference
    }
    saveIcons(icons);
  }
}

// Store original URL for admin recovery
function storeIconOriginalUrl(iconId, originalUrl) {
  let icons = getStoredIcons();
  const iconIndex = icons.findIndex((i) => i.id === iconId);

  if (iconIndex !== -1) {
    icons[iconIndex].originalDataUrl = originalUrl;
    saveIcons(icons);
  }
}

// Get original URL from storage (for admin recovery)
function getIconOriginalUrl(iconId) {
  const icons = getStoredIcons();
  const icon = icons.find((i) => i.id === iconId);
  return icon?.originalDataUrl || icon?.dataUrl || null;
}

// ==========================================
// ICON MANAGER MODULE
// ==========================================

// Cloudinary base URL for SmDeltArt assets
const CLOUDINARY_BASE = "https://res.cloudinary.com/dses6pw9b";

// Default icons from Cloudinary (fallback if no library metadata)
const defaultIconsFallback = [
  `${CLOUDINARY_BASE}/image/upload/v1765722078/github_profile_xlf1ze_e_background_removal_u_image_upload_bg_pnbp79.jpg`,
  `${CLOUDINARY_BASE}/image/upload/v1765143626/__smart_logo_annimated256_a5z0y0.webp`, // Animated webp
  `${CLOUDINARY_BASE}/image/upload/v1726406574/CAD-AI-Robotx150x150transp_f2m3fm.png`,
  `${CLOUDINARY_BASE}/video/upload/v1764691101/01-streaming-studio-demo_h86nap.mp4`, // Demo video
];

const storedIconsKey = "custom-icon-images";
const userCustomizedFlagKey = "hasUserCustomizedIcons";

function getStoredIcons() {
  const stored = localStorage.getItem(storedIconsKey);

  if (stored) {
    return JSON.parse(stored);
  }

  const hasCustomized = localStorage.getItem(userCustomizedFlagKey) === "true";

  if (!hasCustomized) {
    // Try to get from library metadata first
    const libraryIcons = getAssetsFromMetadata("images");
    if (libraryIcons.length > 0) {
      console.log(
        "📚 Using",
        libraryIcons.length,
        "icons from library metadata",
      );
      return libraryIcons;
    }

    // Fallback to Cloudinary defaults
    return defaultIconsFallback.map((url, index) => ({
      id: `default-icon-${index}`,
      dataUrl: url,
    }));
  }

  return [];
}

function saveIcons(icons) {
  localStorage.setItem(storedIconsKey, JSON.stringify(icons));

  if (icons.length > 0) {
    localStorage.setItem(userCustomizedFlagKey, "true");
  }
}

const ASSETS_JSON_SCHEMA = "smdeltart.clipboard.assets";
const ASSETS_JSON_VERSION = 1;
const ASSETS_BASE_FOLDER = "clipboard/assets/images";
const ASSETS_HANDLE_DB = "smdeltart-clipboard-files";
const ASSETS_HANDLE_STORE = "handles";
const ASSETS_HANDLE_KEY = "assets-json";
let linkedAssetsJsonHandle = null;
let linkedLibraryRootHandle = null;

function showAppActionDialog({
  title,
  message,
  summary = "",
  actions = [],
}) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "smart-modal-overlay";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.58);display:flex;align-items:center;justify-content:center;padding:16px;";
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}" style="
        width:min(430px,92vw);padding:18px;border-radius:12px;
        background:var(--panel-bg,#1f2937);color:var(--text-color,#f1f5f9);
        border:1px solid rgba(125,211,252,.35);box-shadow:0 18px 48px rgba(0,0,0,.6);
        font-size:13px;line-height:1.45;">
        <h3 style="margin:0 0 8px;font-size:15px;">${escapeHtml(title)}</h3>
        <div style="white-space:pre-wrap;">${escapeHtml(message)}</div>
        ${
          summary
            ? `<pre style="margin:12px 0 0;padding:9px;border-radius:7px;background:rgba(0,0,0,.24);color:var(--text-muted,#cbd5e1);font:12px/1.5 monospace;white-space:pre-wrap;">${escapeHtml(summary)}</pre>`
            : ""
        }
        <div data-actions style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px;"></div>
      </div>`;
    const actionRow = overlay.querySelector("[data-actions]");
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKey, true);
      overlay.remove();
      resolve(value);
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        done(null);
      }
    };
    actions.forEach((action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action.label;
      button.dataset.action = action.value;
      button.style.cssText = action.primary
        ? "padding:7px 12px;border-radius:7px;border:1px solid rgba(125,211,252,.65);background:rgba(14,165,233,.24);color:inherit;cursor:pointer;font-weight:700;"
        : "padding:7px 12px;border-radius:7px;border:1px solid rgba(148,163,184,.4);background:transparent;color:inherit;cursor:pointer;";
      button.addEventListener("click", () => done(action.value));
      actionRow.appendChild(button);
    });
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) done(null);
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(overlay);
    actionRow.querySelector("button")?.focus();
  });
}

function openAssetsHandleDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const request = indexedDB.open(ASSETS_HANDLE_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSETS_HANDLE_STORE)) {
        db.createObjectStore(ASSETS_HANDLE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("Could not open file-handle storage"));
  });
}

async function readStoredAssetsJsonHandle() {
  const db = await openAssetsHandleDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ASSETS_HANDLE_STORE, "readonly");
    const request = tx.objectStore(ASSETS_HANDLE_STORE).get(ASSETS_HANDLE_KEY);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

async function storeAssetsJsonHandle(handle) {
  const db = await openAssetsHandleDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ASSETS_HANDLE_STORE, "readwrite");
    tx.objectStore(ASSETS_HANDLE_STORE).put(handle, ASSETS_HANDLE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function deleteStoredAssetsJsonHandle() {
  const db = await openAssetsHandleDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ASSETS_HANDLE_STORE, "readwrite");
    tx.objectStore(ASSETS_HANDLE_STORE).delete(ASSETS_HANDLE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function supportsAssetsFileHandles() {
  return (
    typeof window.showOpenFilePicker === "function" &&
    typeof window.showSaveFilePicker === "function"
  );
}

async function ensureAssetsHandlePermission(handle, writable = false) {
  const options = { mode: writable ? "readwrite" : "read" };
  if (
    typeof handle?.queryPermission !== "function" ||
    typeof handle?.requestPermission !== "function"
  ) {
    return true;
  }
  if ((await handle.queryPermission?.(options)) === "granted") return true;
  return (await handle.requestPermission?.(options)) === "granted";
}

function updateAssetsJsonLinkDisplay() {
  const badge = document.getElementById("assetsJsonStatusBadge");
  const linkButton = document.getElementById("linkAssetsJsonBtn");
  const saveButton = document.getElementById("saveAssetsBtn");
  const saveAsButton = document.getElementById("saveAssetsAsBtn");
  const relinkButton = document.getElementById("relinkAssetsJsonBtn");
  const forgetButton = document.getElementById("forgetAssetsJsonBtn");
  const filename = linkedAssetsJsonHandle?.name || "";
  const libraryFolder = linkedLibraryRootHandle?.name || "";

  if (libraryFolder) {
    if (badge) {
      badge.textContent = `Managed by Shared Library: ${libraryFolder}/library.json`;
      badge.title =
        "The linked Library folder is the source of truth. Standalone Assets JSON linking is paused.";
      badge.style.color = "#86efac";
    }
    if (saveButton) {
      saveButton.textContent = "💾 Save Library";
      saveButton.title = "Save Assets through SmΔrt Shared Library";
    }
    [linkButton, saveAsButton, relinkButton, forgetButton].forEach((button) => {
      if (button) button.style.display = "none";
    });
    return;
  }

  if (badge) {
    badge.textContent = filename
      ? `Assets JSON: ${filename}`
      : "Assets JSON: not linked";
    badge.title = filename
      ? `Linked local file: ${filename}`
      : "No Library folder is linked; standalone Assets JSON is available as a fallback.";
    badge.style.color = filename ? "#86efac" : "var(--text-muted)";
  }
  if (saveButton) {
    saveButton.textContent = "💾 Save Assets";
    saveButton.title = "Update the linked assets JSON";
  }
  if (linkButton) linkButton.style.display = filename ? "none" : "";
  if (saveAsButton) saveAsButton.style.display = "";
  if (relinkButton) relinkButton.style.display = filename ? "" : "none";
  if (forgetButton) forgetButton.style.display = filename ? "" : "none";
}

function sanitizeAssetForJson(asset) {
  const isBinary = (value) =>
    (typeof Blob !== "undefined" && value instanceof Blob) ||
    (typeof File !== "undefined" && value instanceof File) ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value);
  return JSON.parse(
    JSON.stringify(asset || {}, (_key, value) => {
      if (isBinary(value) || typeof value === "function") return undefined;
      return value;
    }),
  );
}

function getAssetStableKeys(asset) {
  const pick = (prefix, value) => {
    const normalized = String(value || "")
      .replace(/\\/g, "/")
      .trim()
      .toLowerCase();
    return normalized ? `${prefix}:${normalized}` : "";
  };
  return [
    pick("id", asset?.id || asset?.public_id),
    pick("path", asset?.localPath || asset?.path || asset?.filePath),
    pick("filename", asset?.filename),
    pick("name", asset?.name),
  ].filter(Boolean);
}

function getAssetStableKey(asset) {
  return getAssetStableKeys(asset)[0] || "";
}

function getAssetFileExtension(asset) {
  const mime = String(asset?.mime || asset?.mimeType || "").toLowerCase();
  const byMime = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "video/mp4": ".mp4",
  };
  if (byMime[mime]) return byMime[mime];
  const source = String(
    asset?.filename ||
      asset?.localPath ||
      asset?.path ||
      asset?.filePath ||
      asset?.url ||
      "",
  ).split(/[?#]/)[0];
  const match = source.match(/(\.[a-z0-9]{2,8})$/i);
  return match?.[1]?.toLowerCase() || "";
}

function getSafeAssetFilename(asset, index = 0) {
  const raw =
    asset?.filename ||
    String(asset?.localPath || asset?.path || asset?.filePath || "")
      .replace(/\\/g, "/")
      .split("/")
      .pop() ||
    asset?.name ||
    asset?.id ||
    `asset-${index + 1}`;
  let filename = String(raw)
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.\s-]+|[.\s-]+$/g, "");
  if (!filename) filename = `asset-${index + 1}`;
  if (!/\.[a-z0-9]{2,8}$/i.test(filename)) {
    filename += getAssetFileExtension(asset) || ".png";
  }
  return filename;
}

function normalizeAssetLocalPath(path, filename) {
  const normalized = String(path || "")
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/\/+/g, "/")
    .trim();
  const isInAssetsFolder = normalized
    .toLowerCase()
    .startsWith(`${ASSETS_BASE_FOLDER}/`);
  return {
    localPath: isInAssetsFolder
      ? normalized
      : `${ASSETS_BASE_FOLDER}/${filename}`,
    proposed: !isInAssetsFolder,
    previousPath: normalized,
  };
}

function normalizeAssetRecord(asset, index = 0, defaultSource = "local") {
  const clean = sanitizeAssetForJson(asset);
  const filename = getSafeAssetFilename(clean, index);
  const pathInfo = normalizeAssetLocalPath(
    clean.localPath || clean.path || clean.filePath,
    filename,
  );
  const id =
    clean.id ||
    clean.public_id ||
    clean.localPath ||
    clean.path ||
    clean.filePath ||
    clean.filename ||
    clean.name ||
    `asset-${index + 1}`;
  const record = {
    ...clean,
    id: String(id),
    name: String(
      clean.name || filename.replace(/\.[^.]+$/, "") || id,
    ),
    filename,
    localPath: pathInfo.localPath,
    type: clean.type || "image",
    mime: clean.mime || clean.mimeType || "",
    source: clean.source || defaultSource,
    createdAt: clean.createdAt || clean.addedAt || clean.dateAdded || "",
    updatedAt: clean.updatedAt || clean.modifiedAt || "",
  };
  if (Number.isFinite(Number(clean.size))) record.size = Number(clean.size);
  if (Number.isFinite(Number(clean.width))) record.width = Number(clean.width);
  if (Number.isFinite(Number(clean.height))) record.height = Number(clean.height);
  if (clean.tags !== undefined) record.tags = clean.tags;
  Object.defineProperties(record, {
    _pathProposed: {
      value: Boolean(asset?._pathProposed) || pathInfo.proposed,
      enumerable: false,
    },
    _previousPath: {
      value: asset?._previousPath || pathInfo.previousPath,
      enumerable: false,
    },
  });
  return record;
}

function collectAssetsJsonRecords() {
  const records = new Map();
  const add = (asset, index, source) => {
    const clean = normalizeAssetRecord(asset, index, source);
    const key = getAssetStableKey(clean);
    if (!key) return;
    const merged = { ...(records.get(key) || {}), ...clean };
    Object.defineProperties(merged, {
      _pathProposed: { value: clean._pathProposed, enumerable: false },
      _previousPath: { value: clean._previousPath, enumerable: false },
    });
    records.set(key, merged);
  };

  (window.cloudinaryAssets || []).forEach((asset, index) => {
    add({
      ...asset,
      id: asset.id || asset.public_id || "",
      name: asset.name || asset.filename || asset.id || asset.public_id || "",
      url: asset.url || asset.secure_url || "",
      type: asset.type || "image",
      category: asset.category || "cloudinary",
      source: asset.source || "cloudinary",
    }, index, "cloudinary");
  });

  getStoredIcons().forEach((asset, index) => {
    const id =
      asset.id ||
      asset.path ||
      asset.filePath ||
      asset.name ||
      asset.filename ||
      `local-asset-${index + 1}`;
    add({
      ...asset,
      id,
      name:
        asset.name ||
        asset.filename?.replace(/\.[^.]+$/, "") ||
        String(id),
      path: asset.path || asset.filePath || "",
      url: asset.url || asset.secure_url || asset.dataUrl || "",
      type: asset.type || "image",
      category: asset.category || asset.folder || "custom",
      source: "local",
    }, index, "local");
  });

  return [...records.values()];
}

function assetsJsonComparable(asset) {
  const sortValue = (value) => {
    if (Array.isArray(value)) return value.map(sortValue);
    if (value && typeof value === "object") {
      return Object.keys(value)
        .sort()
        .reduce((result, key) => {
          if (!["createdAt", "updatedAt"].includes(key)) {
            result[key] = sortValue(value[key]);
          }
          return result;
        }, {});
    }
    return value;
  };
  return JSON.stringify(sortValue(sanitizeAssetForJson(asset)));
}

function buildAssetsChangePlan(existingDocument, currentAssets) {
  const existing =
    existingDocument && typeof existingDocument === "object"
      ? existingDocument
      : {};
  const existingAssets = Array.isArray(existing.assets)
    ? existing.assets.map(sanitizeAssetForJson)
    : [];
  const keyToExistingIndexes = new Map();
  existingAssets.forEach((asset, index) => {
    getAssetStableKeys(asset).forEach((key) => {
      if (!keyToExistingIndexes.has(key)) keyToExistingIndexes.set(key, []);
      keyToExistingIndexes.get(key).push(index);
    });
  });
  const matchedExisting = new Set();
  const additions = [];
  const updates = [];
  const unchanged = [];

  currentAssets.forEach((currentAsset, currentIndex) => {
    const current = normalizeAssetRecord(currentAsset, currentIndex);
    let existingIndex = -1;
    for (const key of getAssetStableKeys(current)) {
      existingIndex =
        (keyToExistingIndexes.get(key) || []).find(
          (index) => !matchedExisting.has(index),
        ) ?? -1;
      if (existingIndex >= 0) break;
    }
    const changeId = `asset-${currentIndex}`;
    if (existingIndex < 0) {
      additions.push({ id: changeId, current, currentIndex });
      return;
    }
    matchedExisting.add(existingIndex);
    const previous = existingAssets[existingIndex];
    const merged = {
      ...previous,
      ...current,
      createdAt: previous.createdAt || current.createdAt || "",
      updatedAt: previous.updatedAt || current.updatedAt || "",
    };
    const change = { id: changeId, existingIndex, previous, current, merged };
    if (assetsJsonComparable(previous) === assetsJsonComparable(merged)) {
      unchanged.push(change);
    } else {
      updates.push(change);
    }
  });

  const removals = [];
  existingAssets.forEach((asset, existingIndex) => {
    if (!matchedExisting.has(existingIndex)) {
      removals.push({
        id: `remove-${existingIndex}`,
        existingIndex,
        previous: asset,
      });
    }
  });

  return {
    existingDocument: existing,
    existingAssets,
    additions,
    updates,
    removals,
    unchanged,
    pathProposals: [...additions, ...updates].filter(
      (change) => change.current?._pathProposed,
    ),
  };
}

function finalizeAssetRecord(asset, previous = null, changed = true) {
  const now = new Date().toISOString();
  const clean = sanitizeAssetForJson(asset);
  return {
    ...clean,
    createdAt: previous?.createdAt || clean.createdAt || now,
    updatedAt: changed ? now : previous?.updatedAt || clean.updatedAt || now,
  };
}

function applyAssetsChangePlan(plan, selection) {
  const selectedAdds = new Set(selection.additions || []);
  const selectedUpdates = new Set(selection.updates || []);
  const selectedRemovals = new Set(
    selection.action === "save" ? selection.removals || [] : [],
  );
  const assets = plan.existingAssets.map((asset, index) =>
    finalizeAssetRecord(
      normalizeAssetRecord(asset, index, asset?.source || "linked"),
      asset,
      false,
    ),
  );

  plan.updates.forEach((change) => {
    if (selectedUpdates.has(change.id)) {
      assets[change.existingIndex] = finalizeAssetRecord(
        change.merged,
        change.previous,
        true,
      );
    }
  });
  plan.unchanged.forEach((change) => {
    assets[change.existingIndex] = finalizeAssetRecord(
      change.merged,
      change.previous,
      false,
    );
  });
  plan.removals.forEach((change) => {
    if (selectedRemovals.has(change.id)) assets[change.existingIndex] = null;
  });
  plan.additions.forEach((change) => {
    if (selectedAdds.has(change.id)) {
      assets.push(finalizeAssetRecord(change.current, null, true));
    }
  });

  return {
    ...plan.existingDocument,
    schema: ASSETS_JSON_SCHEMA,
    version: ASSETS_JSON_VERSION,
    updatedAt: new Date().toISOString(),
    baseFolder: ASSETS_BASE_FOLDER,
    assets: assets.filter(Boolean),
  };
}

function getAssetChangeLabel(change) {
  const asset = change.current || change.previous || {};
  const pathNote = asset._pathProposed
    ? ` → ${asset.localPath}`
    : asset.localPath
      ? ` · ${asset.localPath}`
      : "";
  return `${asset.filename || asset.name || asset.id || "Unnamed asset"}${pathNote}`;
}

function showAssetsChangeDialog(plan, filename) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "smart-modal-overlay assets-json-change-modal";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.58);display:flex;align-items:center;justify-content:center;padding:16px;";
    overlay.innerHTML = `
      <div role="dialog" aria-modal="true" aria-label="Update linked assets JSON?" style="
        width:min(560px,94vw);max-height:min(720px,90vh);overflow:auto;padding:18px;border-radius:12px;
        background:var(--panel-bg,#1f2937);color:var(--text-color,#f1f5f9);
        border:1px solid rgba(125,211,252,.35);box-shadow:0 18px 48px rgba(0,0,0,.6);
        font-size:13px;line-height:1.45;">
        <h3 style="margin:0 0 5px;font-size:16px;">Update linked assets JSON?</h3>
        <div style="color:var(--text-muted,#cbd5e1);margin-bottom:12px;">
          File: ${escapeHtml(filename)}<br>
          Proposed paths update JSON metadata only; move matching files into <code>${ASSETS_BASE_FOLDER}/</code> as needed.
        </div>
        <div data-change-groups></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px;">
          <button type="button" data-action="save" style="font-weight:700;">Save changes</button>
          <button type="button" data-action="save-without-removals">Save without removals</button>
          <button type="button" data-action="cancel">Cancel</button>
        </div>
      </div>`;
    const groups = overlay.querySelector("[data-change-groups]");
    const renderGroup = (title, kind, changes, checked) => {
      const section = document.createElement("section");
      section.style.cssText =
        "margin:8px 0;padding:9px;border-radius:8px;background:rgba(0,0,0,.18);";
      const heading = document.createElement("strong");
      heading.textContent = `${title}: ${changes.length}`;
      section.appendChild(heading);
      changes.forEach((change) => {
        const label = document.createElement("label");
        label.style.cssText =
          "display:flex;gap:7px;align-items:flex-start;margin-top:6px;cursor:pointer;";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = checked;
        checkbox.dataset.changeKind = kind;
        checkbox.dataset.changeId = change.id;
        const text = document.createElement("span");
        text.textContent = getAssetChangeLabel(change);
        label.append(checkbox, text);
        section.appendChild(label);
      });
      groups.appendChild(section);
    };
    renderGroup("Add to clipboard/assets/images/", "addition", plan.additions, true);
    renderGroup("Update existing", "update", plan.updates, true);
    renderGroup("Remove from JSON", "removal", plan.removals, false);
    const unchanged = document.createElement("div");
    unchanged.style.cssText = "padding:7px 9px;color:var(--text-muted,#cbd5e1);";
    unchanged.textContent = `Keep unchanged: ${plan.unchanged.length}`;
    groups.appendChild(unchanged);

    let settled = false;
    const finish = (action) => {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKey, true);
      const selected = (kind) =>
        [...overlay.querySelectorAll(`input[data-change-kind="${kind}"]:checked`)]
          .map((input) => input.dataset.changeId);
      overlay.remove();
      resolve({
        action,
        additions: selected("addition"),
        updates: selected("update"),
        removals: selected("removal"),
      });
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        finish("cancel");
      }
    };
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) finish("cancel");
      const action = event.target.closest?.("button[data-action]")?.dataset.action;
      if (action) finish(action);
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(overlay);
    overlay.querySelector('button[data-action="save"]')?.focus();
  });
}

async function readAssetsJsonDocument(handle) {
  const file = await handle.getFile();
  const text = await file.text();
  if (!text.trim()) return {};
  const data = JSON.parse(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Assets JSON must contain a JSON object");
  }
  if (data.assets !== undefined && !Array.isArray(data.assets)) {
    throw new Error('Assets JSON field "assets" must be an array');
  }
  return data;
}

async function writeAssetsJsonDocument(handle, documentData) {
  const writable = await handle.createWritable();
  await writable.write(`${JSON.stringify(documentData, null, 2)}\n`);
  await writable.close();
}

function downloadAssetsJson(documentData, filename = "smdeltart-assets.json") {
  _downloadBlob(
    `${JSON.stringify(documentData, null, 2)}\n`,
    filename,
    "application/json",
  );
  showToast(`Downloaded ${filename}`, "success");
}

function buildAssetsJsonForDownload() {
  const plan = buildAssetsChangePlan({}, collectAssetsJsonRecords());
  return applyAssetsChangePlan(plan, {
    action: "save-without-removals",
    additions: plan.additions.map((change) => change.id),
    updates: [],
    removals: [],
  });
}

async function saveAssetsToLinkedJson() {
  const handle = linkedAssetsJsonHandle;
  if (!handle) return false;
  if (!(await ensureAssetsHandlePermission(handle, true))) {
    throw new Error("Write permission was not granted");
  }
  const existing = await readAssetsJsonDocument(handle);
  const plan = buildAssetsChangePlan(existing, collectAssetsJsonRecords());
  const selection = await showAssetsChangeDialog(plan, handle.name);
  if (selection.action === "cancel") return false;
  const nextDocument = applyAssetsChangePlan(plan, selection);
  await writeAssetsJsonDocument(handle, nextDocument);
  showToast(`Saved Assets JSON: ${handle.name}`, "success");
  return true;
}

async function linkAssetsJsonFile({ saveAfterLink = false } = {}) {
  if (!supportsAssetsFileHandles()) {
    showToast(
      "Local file linking is unavailable in this browser; downloading Assets JSON instead.",
      "warning",
    );
    if (saveAfterLink) downloadAssetsJson(buildAssetsJsonForDownload());
    return false;
  }
  const [handle] = await window.showOpenFilePicker({
    multiple: false,
    types: [
      {
        description: "Assets JSON",
        accept: { "application/json": [".json"] },
      },
    ],
  });
  if (!(await ensureAssetsHandlePermission(handle, true))) {
    throw new Error("Read/write permission was not granted");
  }
  await readAssetsJsonDocument(handle);
  linkedAssetsJsonHandle = handle;
  await storeAssetsJsonHandle(handle);
  updateAssetsJsonLinkDisplay();
  showToast(`Linked Assets JSON: ${handle.name}`, "success");
  if (saveAfterLink) await saveAssetsToLinkedJson();
  return true;
}

async function saveAssetsJsonAs() {
  if (!supportsAssetsFileHandles()) {
    showToast(
      "Save As is unavailable in this browser; downloading Assets JSON instead.",
      "warning",
    );
    downloadAssetsJson(buildAssetsJsonForDownload());
    return;
  }
  const handle = await window.showSaveFilePicker({
    suggestedName: linkedAssetsJsonHandle?.name || "smdeltart-assets.json",
    types: [
      {
        description: "Assets JSON",
        accept: { "application/json": [".json"] },
      },
    ],
  });
  linkedAssetsJsonHandle = handle;
  await storeAssetsJsonHandle(handle);
  updateAssetsJsonLinkDisplay();
  await saveAssetsToLinkedJson();
}

async function saveAssetsJson() {
  if (linkedLibraryRootHandle) {
    await saveUnsavedLibraryItems();
    return;
  }
  if (linkedAssetsJsonHandle) {
    await saveAssetsToLinkedJson();
    return;
  }
  const choice = await showAppActionDialog({
    title: "Link a local assets JSON file first?",
    message:
      "Linking lets Save Assets update the same local JSON file on future saves.",
    actions: [
      { value: "link", label: "Link JSON", primary: true },
      { value: "save-as", label: "Save As new JSON" },
      { value: "download", label: "Download instead" },
      { value: "cancel", label: "Cancel" },
    ],
  });
  if (choice === "link") {
    await linkAssetsJsonFile({ saveAfterLink: true });
  } else if (choice === "save-as") {
    await saveAssetsJsonAs();
  } else if (choice === "download") {
    downloadAssetsJson(buildAssetsJsonForDownload());
  }
}

async function forgetAssetsJsonLink() {
  const confirmed = await showConfirmDialog(
    "Forget the linked Assets JSON file? The file itself will not be deleted.",
    {
      title: "Forget Assets JSON link",
      confirmLabel: "Forget link",
    },
  );
  if (!confirmed) return;
  linkedAssetsJsonHandle = null;
  await deleteStoredAssetsJsonHandle().catch(() => {});
  updateAssetsJsonLinkDisplay();
  showToast("Assets JSON link forgotten", "success");
}

async function setupAssetsJsonSaveFlow() {
  const linkButton = document.getElementById("linkAssetsJsonBtn");
  const saveButton = document.getElementById("saveAssetsBtn");
  const saveAsButton = document.getElementById("saveAssetsAsBtn");
  const relinkButton = document.getElementById("relinkAssetsJsonBtn");
  const forgetButton = document.getElementById("forgetAssetsJsonBtn");

  linkButton?.addEventListener("click", () =>
    linkAssetsJsonFile().catch(handleAssetsJsonError),
  );
  relinkButton?.addEventListener("click", () =>
    linkAssetsJsonFile().catch(handleAssetsJsonError),
  );
  saveButton?.addEventListener("click", () =>
    saveAssetsJson().catch(handleAssetsJsonError),
  );
  saveAsButton?.addEventListener("click", () =>
    saveAssetsJsonAs().catch(handleAssetsJsonError),
  );
  forgetButton?.addEventListener("click", () =>
    forgetAssetsJsonLink().catch(handleAssetsJsonError),
  );

  try {
    linkedAssetsJsonHandle = await readStoredAssetsJsonHandle();
  } catch (_) {
    linkedAssetsJsonHandle = null;
  }
  updateAssetsJsonLinkDisplay();
}

function handleAssetsJsonError(error) {
  if (error?.name === "AbortError") return;
  console.error("Assets JSON save error:", error);
  showToast(`Assets JSON: ${error.message}`, "error");
}

void setupAssetsJsonSaveFlow();


const LIBRARY_ROOT_HANDLE_KEY = "library-root";
const LIBRARY_SAVE_STATE_KEY = "smdeltart-library-save-state";
const LIBRARY_PACKAGE_SCHEMA = "smdeltart.library";
const LIBRARY_PACKAGE_VERSION = 1;
const LOCAL_STORAGE_GUIDE_BYTES = 5 * 1024 * 1024;
let libraryStorageRefreshTimer = null;
const widgetsSharedLibrary = new WidgetsSharedLibrary();
let sharedLibraryStatus = { linked: false, permission: "not-linked" };

async function readStoredLibraryRootHandle() {
  const db = await openAssetsHandleDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ASSETS_HANDLE_STORE, "readonly");
    const request = tx
      .objectStore(ASSETS_HANDLE_STORE)
      .get(LIBRARY_ROOT_HANDLE_KEY);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

async function storeLibraryRootHandle(handle) {
  const db = await openAssetsHandleDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ASSETS_HANDLE_STORE, "readwrite");
    tx
      .objectStore(ASSETS_HANDLE_STORE)
      .put(handle, LIBRARY_ROOT_HANDLE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function deleteStoredLibraryRootHandle() {
  const db = await openAssetsHandleDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ASSETS_HANDLE_STORE, "readwrite");
    tx.objectStore(ASSETS_HANDLE_STORE).delete(LIBRARY_ROOT_HANDLE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function parseLocalArray(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn(`Could not parse local Library section ${key}:`, error);
    return [];
  }
}

function collectLibraryPackageSections() {
  return {
    clips: clips.map(normalizeClip).filter(Boolean),
    snippets: getStoredSnippets().map((snippet) => ({ ...snippet })),
    snippetFolders: getStoredFolders().map((folder) => ({ ...folder })),
    assets: collectAssetsJsonRecords().map(sanitizeAssetForJson),
    icons: readCustomIconLibrary().map((icon) => ({ ...icon })),
    emojis: parseLocalArray("custom-emojis"),
    models3d: parseLocalArray("custom-3d-assets"),
  };
}

function hashLibraryValue(value) {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function buildLibraryFingerprint(sections) {
  const fingerprint = {};
  Object.entries(sections).forEach(([section, records]) => {
    (Array.isArray(records) ? records : []).forEach((record, index) => {
      const identity =
        record?.id ||
        record?.sourcePath ||
        record?.path ||
        record?.name ||
        record?.text ||
        record?.content?.slice?.(0, 80) ||
        index;
      fingerprint[`${section}:${identity}`] = hashLibraryValue(record);
    });
  });
  return fingerprint;
}

function readLibrarySaveState() {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(LIBRARY_SAVE_STATE_KEY) || "{}",
    );
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function countUnsavedLibraryItems(sections = collectLibraryPackageSections()) {
  return widgetsSharedLibrary.countUnsaved(sections);
}

function getLocalStorageUsageBytes() {
  let bytes = 0;
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index) || "";
    const value = localStorage.getItem(key) || "";
    bytes += new Blob([key, value]).size;
  }
  return bytes;
}

function formatStorageBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function updateLibraryPersistencePanel() {
  const usage = getLocalStorageUsageBytes();
  const percent = Math.min(
    100,
    Math.round((usage / LOCAL_STORAGE_GUIDE_BYTES) * 100),
  );
  const bar = document.getElementById("libraryStorageBarFill");
  const label = document.getElementById("libraryStorageUsageText");
  const unsavedBadge = document.getElementById("libraryUnsavedBadge");
  const saveButton = document.getElementById("saveUnsavedLibraryBtn");
  const status = document.getElementById("libraryFolderStatus");
  const linkButton = document.getElementById("linkLibraryFolderBtn");
  const forgetButton = document.getElementById("forgetLibraryFolderBtn");

  if (bar) {
    bar.style.width = `${percent}%`;
    bar.style.background =
      percent >= 90 ? "#ef4444" : percent >= 70 ? "#f59e0b" : "#10b981";
  }
  if (label) {
    label.textContent = `${formatStorageBytes(usage)} / ~5 MB (${percent}%)`;
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.quota) {
        label.title = `Total origin storage: ${formatStorageBytes(
          estimate.usage || 0,
        )} / ${formatStorageBytes(estimate.quota)}`;
      }
    } catch {
      label.title = "Approximate localStorage usage";
    }
  }

  const unsaved = countUnsavedLibraryItems();
  if (unsavedBadge) {
    unsavedBadge.textContent = `${unsaved} unsaved`;
    unsavedBadge.style.color = unsaved ? "#fbbf24" : "#86efac";
  }
  if (saveButton) {
    saveButton.disabled = unsaved === 0;
    saveButton.style.opacity = unsaved === 0 ? "0.55" : "1";
  }

  const folderName = sharedLibraryStatus?.folderName || "";
  if (status) {
    status.textContent = folderName
      ? `Folder: ${folderName}`
      : "Folder: not linked";
    status.style.color = folderName ? "#86efac" : "var(--text-muted)";
  }
  if (linkButton) {
    linkButton.textContent = folderName
      ? "📁 Open Library Hub"
      : "📁 Link Library Hub";
  }
  if (forgetButton) forgetButton.style.display = folderName ? "" : "none";
}

async function getOrCreateLibraryStructure(rootHandle) {
  const clipsDir = await rootHandle.getDirectoryHandle("clips", {
    create: true,
  });
  const clipAssetsDir = await clipsDir.getDirectoryHandle("assets", {
    create: true,
  });
  const assetsDir = await rootHandle.getDirectoryHandle("assets", {
    create: true,
  });

  const structure = {
    root: rootHandle,
    clips: clipsDir,
    clipAssets: {
      images: await clipAssetsDir.getDirectoryHandle("images", {
        create: true,
      }),
      audio: await clipAssetsDir.getDirectoryHandle("audio", {
        create: true,
      }),
      video: await clipAssetsDir.getDirectoryHandle("video", {
        create: true,
      }),
    },
    assets: assetsDir,
    assetMedia: {
      images: await assetsDir.getDirectoryHandle("images", { create: true }),
      audio: await assetsDir.getDirectoryHandle("audio", { create: true }),
      video: await assetsDir.getDirectoryHandle("video", { create: true }),
      models3d: await assetsDir.getDirectoryHandle("3d", { create: true }),
    },
    snippets: await rootHandle.getDirectoryHandle("snippets", {
      create: true,
    }),
    icons: await rootHandle.getDirectoryHandle("icons", { create: true }),
    emojis: await rootHandle.getDirectoryHandle("emojis", { create: true }),
  };
  return structure;
}

async function writeLibraryJsonFile(directoryHandle, filename, data) {
  const handle = await directoryHandle.getFileHandle(filename, {
    create: true,
  });
  const writable = await handle.createWritable();
  await writable.write(`${JSON.stringify(data, null, 2)}\n`);
  await writable.close();
}

function getLibraryMediaKind(record, dataUrl) {
  const declared = String(record?.type || record?.mediaType || "").toLowerCase();
  const mime = dataUrl.match(/^data:([^;,]+)/)?.[1]?.toLowerCase() || "";
  if (declared.includes("audio") || mime.startsWith("audio/")) return "audio";
  if (declared.includes("video") || mime.startsWith("video/")) return "video";
  if (
    declared.includes("3d") ||
    /model|gltf|glb/.test(declared) ||
    mime.startsWith("model/")
  ) {
    return "models3d";
  }
  return "images";
}

function getLibraryMediaFilename(record, dataUrl, index) {
  const mime = dataUrl.match(/^data:([^;,]+)/)?.[1]?.toLowerCase() || "";
  const extensionByMime = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/svg+xml": "svg",
    "audio/webm": "webm",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "model/gltf-binary": "glb",
    "model/gltf+json": "gltf",
  };
  const extension = extensionByMime[mime] || "bin";
  const base = String(
    record?.name || record?.filename || record?.id || `item-${index + 1}`,
  )
    .replace(/\.[a-z0-9]{2,8}$/i, "")
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^[.\s-]+|[.\s-]+$/g, "")
    .slice(0, 100);
  return `${base || `item-${index + 1}`}-${index + 1}.${extension}`;
}

async function materializeEmbeddedLibraryMedia(
  records,
  directoryMap,
  relativeBase,
) {
  const output = [];
  let materialized = 0;

  for (let index = 0; index < records.length; index++) {
    const record = JSON.parse(JSON.stringify(records[index]));
    const dataField = ["content", "dataUrl", "url"].find((field) =>
      String(record?.[field] || "").startsWith("data:"),
    );
    if (!dataField) {
      output.push(record);
      continue;
    }

    const dataUrl = record[dataField];
    const kind = getLibraryMediaKind(record, dataUrl);
    const directory = directoryMap[kind] || directoryMap.images;
    const filename = getLibraryMediaFilename(record, dataUrl, index);

    try {
      const blob = await (await fetch(dataUrl)).blob();
      const fileHandle = await directory.getFileHandle(filename, {
        create: true,
      });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();

      const relativePath = `${relativeBase}/${kind === "models3d" ? "3d" : kind}/${filename}`;
      ["content", "dataUrl", "url"].forEach((field) => {
        if (String(record?.[field] || "").startsWith("data:")) {
          delete record[field];
        }
      });
      record.localPath = relativePath;
      record.storage = "file";
      materialized++;
    } catch (error) {
      console.warn(`Could not write embedded media ${filename}:`, error);
    }
    output.push(record);
  }

  return { records: output, materialized };
}

async function linkLibraryRootFolder() {
  sharedLibraryStatus = await widgetsSharedLibrary.connect({ interactive: true });
  linkedLibraryRootHandle = sharedLibraryStatus.linked
    ? { name: sharedLibraryStatus.folderName }
    : null;
  await updateLibraryPersistencePanel();
  updateAssetsJsonLinkDisplay();
  showToast(
    sharedLibraryStatus.linked
      ? `Shared Library ready: ${sharedLibraryStatus.folderName}`
      : "Library Hub opened. Choose a Library folder there, then save again.",
    sharedLibraryStatus.linked ? "success" : "warning",
  );
  return sharedLibraryStatus;
}

function downloadLibraryPackageJson(sections) {
  const documentData = {
    schema: LIBRARY_PACKAGE_SCHEMA,
    version: LIBRARY_PACKAGE_VERSION,
    exportedAt: new Date().toISOString(),
    sections,
  };
  _downloadBlob(
    `${JSON.stringify(documentData, null, 2)}\n`,
    "smdeltart-library.json",
    "application/json",
  );
}

async function saveUnsavedLibraryItemsV1() {
  const sections = collectLibraryPackageSections();

  if (!linkedLibraryRootHandle) {
    if (typeof window.showDirectoryPicker !== "function") {
      downloadLibraryPackageJson(sections);
      showToast(
        "Folder linking is unavailable; downloaded a portable Library JSON instead.",
        "warning",
      );
      return;
    }
    await linkLibraryRootFolder();
  }
  if (!linkedLibraryRootHandle) return;
  if (!(await ensureAssetsHandlePermission(linkedLibraryRootHandle, true))) {
    throw new Error("Library folder permission was not granted");
  }

  const structure = await getOrCreateLibraryStructure(
    linkedLibraryRootHandle,
  );
  const clipsResult = await materializeEmbeddedLibraryMedia(
    sections.clips,
    structure.clipAssets,
    "clips/assets",
  );
  const assetsResult = await materializeEmbeddedLibraryMedia(
    sections.assets,
    structure.assetMedia,
    "assets",
  );

  await writeLibraryJsonFile(structure.clips, "clips.json", {
    schema: `${LIBRARY_PACKAGE_SCHEMA}.clips`,
    version: LIBRARY_PACKAGE_VERSION,
    items: clipsResult.records,
  });
  await writeLibraryJsonFile(structure.assets, "assets.json", {
    schema: `${LIBRARY_PACKAGE_SCHEMA}.assets`,
    version: LIBRARY_PACKAGE_VERSION,
    items: assetsResult.records,
  });
  await writeLibraryJsonFile(structure.snippets, "snippets.json", {
    schema: `${LIBRARY_PACKAGE_SCHEMA}.snippets`,
    version: LIBRARY_PACKAGE_VERSION,
    folders: sections.snippetFolders,
    items: sections.snippets,
  });
  await writeLibraryJsonFile(structure.icons, "icons.json", {
    schema: `${LIBRARY_PACKAGE_SCHEMA}.icons`,
    version: LIBRARY_PACKAGE_VERSION,
    items: sections.icons,
  });
  await writeLibraryJsonFile(structure.emojis, "emojis.json", {
    schema: `${LIBRARY_PACKAGE_SCHEMA}.emojis`,
    version: LIBRARY_PACKAGE_VERSION,
    items: sections.emojis,
  });
  await writeLibraryJsonFile(structure.assetMedia.models3d, "models.json", {
    schema: `${LIBRARY_PACKAGE_SCHEMA}.models3d`,
    version: LIBRARY_PACKAGE_VERSION,
    items: sections.models3d,
  });

  const counts = Object.fromEntries(
    Object.entries(sections).map(([key, records]) => [key, records.length]),
  );
  await writeLibraryJsonFile(structure.root, "library.json", {
    schema: LIBRARY_PACKAGE_SCHEMA,
    version: LIBRARY_PACKAGE_VERSION,
    savedAt: new Date().toISOString(),
    counts,
    materializedMedia:
      clipsResult.materialized + assetsResult.materialized,
    folders: [
      "clips/assets/images",
      "clips/assets/audio",
      "clips/assets/video",
      "clipboard/assets/images",
      "assets/audio",
      "assets/video",
      "clipboard/assets/3d",
      "snippets",
      "icons",
      "emojis",
    ],
  });

  localStorage.setItem(
    LIBRARY_SAVE_STATE_KEY,
    JSON.stringify({
      savedAt: new Date().toISOString(),
      fingerprint: buildLibraryFingerprint(sections),
    }),
  );
  await updateLibraryPersistencePanel();
  showToast(
    `Saved Library (${Object.values(counts).reduce((sum, count) => sum + count, 0)} items)`,
    "success",
  );
}

async function saveUnsavedLibraryItems() {
  if (!widgetsSharedLibrary.client.port) await linkLibraryRootFolder();
  sharedLibraryStatus = await widgetsSharedLibrary.connect();
  if (!sharedLibraryStatus.linked || sharedLibraryStatus.permission !== "granted") {
    throw new Error("Choose or restore the shared Library folder in Library Hub, then save again.");
  }
  const result = await widgetsSharedLibrary.saveSections(
    collectLibraryPackageSections(),
  );
  linkedLibraryRootHandle = { name: sharedLibraryStatus.folderName };
  await updateLibraryPersistencePanel();
  updateAssetsJsonLinkDisplay();
  showToast(
    `Saved ${result.savedCount} item${result.savedCount === 1 ? "" : "s"} to Shared Library${result.reusedAssets ? ` (${result.reusedAssets} assets reused)` : ""}`,
    "success",
  );
}

async function forgetLibraryRootFolder() {
  if (widgetsSharedLibrary.client.port) {
    sharedLibraryStatus = await widgetsSharedLibrary.forget();
  } else {
    sharedLibraryStatus = { linked: false, permission: "not-linked" };
  }
  linkedLibraryRootHandle = null;
  await updateLibraryPersistencePanel();
  updateAssetsJsonLinkDisplay();
  showToast("Shared Library link forgotten; files were not deleted.", "success");
}

function handleLibraryPersistenceError(error) {
  if (error?.name === "AbortError") return;
  console.error("Library persistence error:", error);
  showToast(`Library save: ${error.message}`, "error");
}

async function setupLibraryPersistencePanel() {
  document
    .getElementById("linkLibraryFolderBtn")
    ?.addEventListener("click", () =>
      linkLibraryRootFolder().catch(handleLibraryPersistenceError),
    );
  document
    .getElementById("saveUnsavedLibraryBtn")
    ?.addEventListener("click", () =>
      saveUnsavedLibraryItems().catch(handleLibraryPersistenceError),
    );
  document
    .getElementById("forgetLibraryFolderBtn")
    ?.addEventListener("click", () =>
      forgetLibraryRootFolder().catch(handleLibraryPersistenceError),
    );

  widgetsSharedLibrary.client.addEventListener("status", (event) => {
    sharedLibraryStatus = event.detail || { linked: false };
    linkedLibraryRootHandle = sharedLibraryStatus.linked
      ? { name: sharedLibraryStatus.folderName }
      : null;
    void updateLibraryPersistencePanel();
    updateAssetsJsonLinkDisplay();
  });
  await updateLibraryPersistencePanel();
  updateAssetsJsonLinkDisplay();
  if (libraryStorageRefreshTimer) clearInterval(libraryStorageRefreshTimer);
  libraryStorageRefreshTimer = setInterval(
    () => void updateLibraryPersistencePanel(),
    2500,
  );
}

if (document.readyState === "loading") {
  window.addEventListener(
    "DOMContentLoaded",
    () => void setupLibraryPersistencePanel(),
    { once: true },
  );
} else {
  setTimeout(() => void setupLibraryPersistencePanel(), 0);
}

/** Trigger a browser file download. */
function _downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Async version that waits for metadata to load
async function loadStoredIconsAsync() {
  if (!iconLibraryContainer) return;

  // Load metadata first
  await loadLibraryMetadata();

  const icons = getStoredIcons();

  iconLibraryContainer.innerHTML = `
        <div class="icon-dropzone-text">Drop images here or click "Add Icon" button</div>
    `;

  icons.forEach((icon) => {
    const iconElement = createIconElement(icon);
    iconLibraryContainer.appendChild(iconElement);
  });

  console.log("📚 Loaded", icons.length, "icons");
}

function loadStoredIcons() {
  if (!iconLibraryContainer) return;

  const icons = getStoredIcons();

  iconLibraryContainer.innerHTML = `
        <div class="icon-dropzone-text">Drop images here or click "Add Icon" button</div>
    `;

  icons.forEach((icon) => {
    const iconElement = createIconElement(icon);
    iconLibraryContainer.appendChild(iconElement);
  });
}

function createIconElement(icon) {
  const element = document.createElement("div");
  const mediaType = icon.mediaType || getMediaType(icon.dataUrl);
  element.className =
    "library-item icon-item" + (icon.encrypted ? " encrypted-asset" : "");
  element.dataset.type = mediaType;
  element.dataset.content = icon.encrypted ? "" : icon.dataUrl; // Don't allow copy if encrypted
  element.dataset.id = icon.id;

  // Store metadata for preview
  element.dataset.name = icon.name || extractFilename(icon.dataUrl);
  element.dataset.addedDate = icon.addedDate || new Date().toISOString();

  // Handle encrypted assets - generate fake name
  if (icon.encrypted) {
    element.dataset.encrypted = "true";
    element.dataset.originalContent = icon.encryptedContent;
    element.dataset.placeholderSeed = icon.placeholderSeed;
    // Generate fake name from seed
    const fakeSeed = icon.placeholderSeed || 0;
    const fakeNames = [
      "asset",
      "image",
      "photo",
      "file",
      "media",
      "item",
      "content",
    ];
    element.dataset.name = `${fakeNames[fakeSeed % fakeNames.length]}_${fakeSeed}.enc`;
    element.title = "Click fullscreen to view";
  }

  // Handle video vs image preview
  let previewHtml;

  // Show plain random placeholder for encrypted assets (no encryption indicator)
  if (icon.encrypted) {
    const seed = icon.placeholderSeed || Math.floor(Math.random() * 1000);
    const placeholderUrl = `https://picsum.photos/seed/${seed}/100/100`;
    previewHtml = `
            <div class="encrypted-asset-placeholder" style="width:100%;height:100%;">
                <img src="${placeholderUrl}" style="width:100%;height:100%;object-fit:cover;" alt="Asset" onerror="this.src='https://picsum.photos/100/100?random=${seed}';">
            </div>
        `;
  } else if (mediaType === "video") {
    previewHtml = `
            <video src="${icon.dataUrl}" muted loop preload="metadata" 
                   onmouseenter="this.play()" onmouseleave="this.pause();this.currentTime=0;"
                   style="max-width: 100%; max-height: 100%; object-fit: contain;">
            </video>
            <div class="video-badge">🎬</div>
        `;
  } else {
    // Handle animated webp - don't lazy load animated content
    const isAnimated =
      icon.dataUrl.includes(".webp") || icon.dataUrl.includes(".gif");
    previewHtml = `
            <img src="${icon.dataUrl}" alt="Icon" ${isAnimated ? "" : 'loading="lazy"'}>
        `;
  }

  const displayName =
    element.dataset.name || extractFilename(icon.dataUrl) || "Asset";

  // Determine if it's an SVG for edit button
  const isSvg =
    icon.dataUrl &&
    (icon.dataUrl.includes("image/svg") || icon.dataUrl.endsWith(".svg"));

  // Simplified action buttons: Edit (SVG only), Copy, Delete
  element.innerHTML = `
        <div class="library-preview">
            ${previewHtml}
        </div>
        <div class="asset-label" title="${displayName}">${displayName}</div>
        <div class="item-actions">
            ${isSvg && !icon.encrypted ? `<button class="item-action edit" onclick="event.stopPropagation(); openInSvgEditor('${icon.id}')" title="Edit SVG">✏️</button>` : ""}
            <button class="item-action copy" onclick="event.stopPropagation(); copyAssetDirect(this.closest('.library-item'))" title="Copy to system clipboard">📋</button>
            <button class="item-action add-clip" onclick="event.stopPropagation(); addAssetToClips(this.closest('.library-item'))" title="Add to Clips">＋</button>
            <button class="item-action delete" onclick="event.stopPropagation(); deleteIconFromStorage('${icon.id}')" title="Delete">🗑️</button>
        </div>
    `;

  return element;
}

// Extract filename from URL
function extractFilename(url) {
  try {
    const pathname = new URL(url, window.location.href).pathname;
    return pathname.split("/").pop() || "Unknown";
  } catch {
    return url.split("/").pop() || "Unknown";
  }
}

// Show asset preview modal with metadata (globally accessible for onclick handlers)
window.showAssetPreview = function showAssetPreview(element) {
  let dataUrl = element.dataset.content;
  const mediaType = element.dataset.type || "image";
  const isEncrypted = element.dataset.encrypted === "true";

  // If encrypted, show delta password popup
  if (isEncrypted) {
    showAssetDecryptModal(element);
    return;
  }

  // Not encrypted - show preview directly
  showAssetPreviewModal(element, dataUrl, false);
};

// Show delta-styled password modal for asset decryption
// Show asset decryption using unified vault
function showAssetDecryptModal(element) {
  // If enigma vault is already unlocked (30s window), decrypt directly
  if (enigmaIsDecrypted) {
    decryptAssetWithVaultKey(element);
    return;
  }

  // Show unified vault popup for decryption
  ClipboardVault.showVaultPopup({
    headerTitle: "Decrypt Asset",
    subtitle: "Enter vault password to unlock",
    context: "asset",
    onUnlock: () => {
      // Sync enigma state with vault
      enigmaIsDecrypted = true;
      // After unlock, decrypt the asset
      decryptAssetWithVaultKey(element);
    },
  });
}

// Decrypt asset using vault's password (same as encryption)
function decryptAssetWithVaultKey(element) {
  const encryptedContent = element.dataset.originalContent;
  const iconId = element.dataset.id;

  // Gather ALL possible backup sources
  const icons = getStoredIcons();
  const icon = icons.find((i) => i.id === iconId);

  // Check multiple backup sources for a valid URL
  const possibleBackups = [
    icon?.originalDataUrl,
    icon?.dataUrl,
    element.dataset.content, // Sometimes content wasn't cleared
  ].filter((url) => url && isValidAssetUrl(url));

  const validBackup = possibleBackups[0] || null;

  console.log("🔍 Decrypt attempt for:", iconId);
  console.log("📦 Possible backups found:", possibleBackups.length);
  console.log("📦 Valid backup:", validBackup?.substring(0, 60));

  // If we have a valid backup and NO password yet, just use backup directly
  if (validBackup && !ClipboardVault.currentPassword) {
    console.log("✅ Using backup directly (no decryption needed)");
    showToast("🔓 Restored from backup", "success");
    showAssetPreviewModal(element, validBackup, true);
    return;
  }

  if (!encryptedContent) {
    // No encrypted content - try backup
    if (validBackup) {
      console.log("✅ No encrypted content but found backup URL");
      showToast("🔓 Restored from backup", "success");
      showAssetPreviewModal(element, validBackup, true);
      return;
    }
    showToast("No encrypted content found", "error");
    return;
  }

  // Check if we have the current password (vault is unlocked)
  if (!ClipboardVault.currentPassword) {
    console.log(
      "No current password - vault not unlocked. Showing vault popup...",
    );
    ClipboardVault.showVaultPopup({
      headerTitle: "Decrypt Asset",
      subtitle: "Enter vault password to unlock",
      context: "asset",
      onUnlock: () => {
        enigmaIsDecrypted = true;
        decryptAssetWithVaultKey(element);
      },
    });
    return;
  }

  const password = ClipboardVault.currentPassword;
  console.log("🔓 Trying to decrypt with password length:", password.length);

  // Try multiple key formats
  const keyFormats = [
    { name: "NEW", key: "smdeltart-asset-" + password },
    {
      name: "OLD_HASH",
      key:
        "smdeltart-vault-asset-" + localStorage.getItem("enigma-master-hash"),
    },
    { name: "SIMPLE", key: password },
    { name: "ENIGMA", key: "enigma-" + password },
    {
      name: "HASH_ONLY",
      key: localStorage.getItem("enigma-master-hash") || "",
    },
  ];

  for (const format of keyFormats) {
    if (!format.key) continue;

    const decryptedUrl = enigmaDecrypt(encryptedContent, format.key);
    console.log(
      `🔓 Trying ${format.name} format...`,
      decryptedUrl?.substring(0, 40),
    );

    // Check if decryption produced a valid URL
    if (decryptedUrl && isValidAssetUrl(decryptedUrl)) {
      console.log(`✅ Decrypted with ${format.name} format!`);

      // Re-encrypt with NEW format for future
      if (format.name !== "NEW") {
        const newKey = "smdeltart-asset-" + password;
        const newEncrypted = enigmaEncrypt(decryptedUrl, newKey);
        element.dataset.originalContent = newEncrypted;
        saveIconEncryptionState(
          element.dataset.id,
          true,
          newEncrypted,
          element.dataset.placeholderSeed,
        );
        console.log("🔄 Migrated to NEW key format");
      }

      showToast("🔓 Asset decrypted", "success");
      showAssetPreviewModal(element, decryptedUrl, true);
      return;
    }
  }

  // All key formats failed - USE BACKUP (this is the reliable fallback)
  console.log("❌ All key formats failed, checking backup...");

  if (validBackup) {
    console.log("✅ Restored from backup URL:", validBackup.substring(0, 60));
    showToast("🔓 Restored from backup", "success");
    showAssetPreviewModal(element, validBackup, true);
    return;
  }

  // No recovery possible - show admin recovery option
  console.log("❌ No valid backup found - showing recovery options");
  showAssetRecoveryModal(element, iconId);
}

// Helper to check if URL is a valid asset URL (strict validation)
function isValidAssetUrl(url) {
  if (!url || typeof url !== "string" || url.length < 10) return false;

  // Data URLs must have proper format: data:image/xxx;base64,
  if (url.startsWith("data:")) {
    return url.includes(";base64,") && url.length > 50;
  }

  // HTTP URLs must be properly formatted
  if (url.startsWith("http://") || url.startsWith("https://")) {
    // Must have a valid domain structure (at least x.xx)
    const urlPart = url.substring(url.indexOf("://") + 3);
    return (
      urlPart.includes(".") && !urlPart.includes("{") && !urlPart.includes("^")
    );
  }

  // Blob URLs
  if (url.startsWith("blob:")) {
    return url.length > 10;
  }

  // Relative asset paths - must be clean paths without garbage characters
  if (
    url.startsWith("assets/") ||
    url.startsWith("./assets/") ||
    url.startsWith("/assets/")
  ) {
    // Check for garbage characters that indicate XOR corruption
    const hasGarbage = /[\{\}\^\|\[\]<>]/.test(url);
    const hasValidExtension =
      /\.(png|jpg|jpeg|gif|webp|svg|mp4|webm)($|\?)/i.test(url);
    return !hasGarbage && hasValidExtension;
  }

  // Cloudinary URLs
  if (url.includes("cloudinary.com") || url.includes("res.cloudinary")) {
    return true;
  }

  return false;
}

// Show recovery options when decryption fails completely
function showAssetRecoveryModal(element, iconId) {
  const modal = document.createElement("div");
  modal.id = "assetRecoveryModal";
  modal.style.cssText =
    "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); z-index: 100002; align-items: center; justify-content: center;";

  modal.innerHTML = `
        <div style="background: var(--card-bg, #1a1a2e); border: 2px solid #ef4444; border-radius: 8px; padding: 16px; max-width: 320px; width: 90%;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                <span style="font-size: 20px;">⚠️</span>
                <span style="color: #ef4444; font-size: 14px; font-weight: 600;">Asset Recovery Failed</span>
            </div>
            <p style="color: var(--text-muted, #888); font-size: 11px; margin: 0 0 16px 0; line-height: 1.5;">
                The original image could not be recovered. This asset may have been encrypted with a different password or the backup was corrupted.
            </p>
            <div style="display: flex; flex-direction: column; gap: 8px;">
                <button id="removeCorruptedBtn" style="width: 100%; padding: 10px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">
                    🗑️ Delete This Asset
                </button>
                <button id="keepEncryptedBtn" style="width: 100%; padding: 10px; background: var(--card-bg, #2a2a4e); color: var(--text-color, #ccc); border: 1px solid var(--border-color, #444); border-radius: 6px; cursor: pointer; font-size: 11px;">
                    Keep (Stay Encrypted)
                </button>
            </div>
        </div>
    `;

  document.body.appendChild(modal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });

  modal.querySelector("#removeCorruptedBtn")?.addEventListener("click", () => {
    deleteIconFromStorage(iconId);
    modal.remove();
    showToast("🗑️ Corrupted asset removed", "info");
  });

  modal.querySelector("#keepEncryptedBtn")?.addEventListener("click", () => {
    modal.remove();
    showToast("Asset kept as encrypted", "info");
  });
}

// Admin bypass modal - allows removing encryption when password is lost
function showAdminBypassModal(element) {
  const modal = document.createElement("div");
  modal.id = "adminBypassModal";
  modal.style.cssText =
    "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); z-index: 100001; align-items: center; justify-content: center;";

  modal.innerHTML = `
        <div style="background: var(--card-bg, #1a1a2e); border: 1px solid #f59e0b; border-radius: 8px; padding: 16px; max-width: 320px; width: 90%;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                <span style="font-size: 16px; color: #f59e0b;">⚠️</span>
                <span style="color: #f59e0b; font-size: 13px; font-weight: 600;">Admin Bypass</span>
            </div>
            <p style="color: var(--text-color, #e0e0e0); font-size: 11px; margin: 0 0 12px 0; line-height: 1.4;">
                The encrypted content cannot be recovered without the original password. Choose an action:
            </p>
            
            <div style="display: flex; flex-direction: column; gap: 8px;">
                <button id="adminRemoveAsset" style="padding: 10px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">🗑️ Remove This Asset</button>
                <button id="adminRemoveAllEncrypted" style="padding: 10px; background: #dc2626; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">⚠️ Remove ALL Encrypted Assets</button>
                <button id="adminExportEncrypted" style="padding: 10px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">📤 Export Encrypted Data (JSON)</button>
                <button id="adminCancelBtn" style="padding: 8px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #333); border-radius: 6px; cursor: pointer; font-size: 11px;">Cancel</button>
            </div>
        </div>
    `;

  document.body.appendChild(modal);

  // Remove this asset
  modal.querySelector("#adminRemoveAsset").onclick = () => {
    const iconLibrary = JSON.parse(localStorage.getItem("iconLibrary") || "[]");
    const assetId = element.dataset.id;
    const filteredLibrary = iconLibrary.filter((item) => item.id !== assetId);
    localStorage.setItem("iconLibrary", JSON.stringify(filteredLibrary));
    element.remove();
    modal.remove();
    showToast("Asset removed", "success");
    logAdminAction("remove_single_asset", { assetId });
  };

  // Remove all encrypted assets
  modal.querySelector("#adminRemoveAllEncrypted").onclick = () => {
    if (
      !confirm(
        "⚠️ This will permanently remove ALL encrypted assets. Are you sure?",
      )
    )
      return;

    const iconLibrary = JSON.parse(localStorage.getItem("iconLibrary") || "[]");
    const encryptedCount = iconLibrary.filter((item) => item.encrypted).length;
    const filteredLibrary = iconLibrary.filter((item) => !item.encrypted);
    localStorage.setItem("iconLibrary", JSON.stringify(filteredLibrary));

    // Remove from DOM
    document
      .querySelectorAll('.library-item[data-encrypted="true"]')
      .forEach((el) => el.remove());

    modal.remove();
    showToast(`Removed ${encryptedCount} encrypted assets`, "warning");
    logAdminAction("remove_all_encrypted", { count: encryptedCount });
  };

  // Export encrypted data
  modal.querySelector("#adminExportEncrypted").onclick = () => {
    const iconLibrary = JSON.parse(localStorage.getItem("iconLibrary") || "[]");
    const encryptedAssets = iconLibrary.filter((item) => item.encrypted);

    const exportData = {
      exportDate: new Date().toISOString(),
      count: encryptedAssets.length,
      assets: encryptedAssets,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `encrypted-assets-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);

    modal.remove();
    showToast(`Exported ${encryptedAssets.length} encrypted assets`, "success");
    logAdminAction("export_encrypted", { count: encryptedAssets.length });
  };

  modal.querySelector("#adminCancelBtn").onclick = () => modal.remove();
  modal.onclick = (e) => {
    if (e.target === modal) modal.remove();
  };
}

// Log admin actions (can be extended with Discord webhook)
function logAdminAction(action, data = {}) {
  const logEntry = {
    action,
    timestamp: new Date().toISOString(),
    ...data,
  };

  console.log("🔐 Admin Action:", logEntry);

  // Discord webhook logging
  const webhookUrl =
    localStorage.getItem("smdeltartAdminWebhook") ||
    "https://discord.com/api/webhooks/1396080577316130816/4wNP8rUJ1vHnFxQzpmZK-Noo7adpQ9ElFLWqsa1n1O1S8LzUYRu1KPCv9QBOkYzt0r_O";
  if (webhookUrl) {
    fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `🔐 **Admin Action**: ${action}`,
        embeds: [
          {
            title: "Clipboard Manager Admin Log",
            description: `Action: ${action}`,
            fields: Object.entries(data).map(([k, v]) => ({
              name: k,
              value: String(v),
              inline: true,
            })),
            timestamp: new Date().toISOString(),
            color: 0xf59e0b,
          },
        ],
      }),
    }).catch((e) => console.log("Webhook failed:", e));
  }
}

// Show reset encryption password modal
function showResetEncryptionPasswordModal() {
  const modal = document.createElement("div");
  modal.id = "resetEncryptionPwdModal";
  modal.style.cssText =
    "display: flex; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.6); z-index: 100000; align-items: center; justify-content: center;";

  modal.innerHTML = `
        <div style="background: var(--card-bg, #1a1a2e); border: 1px solid var(--border-color, #333); border-radius: 8px; padding: 16px; max-width: 300px; width: 90%;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                <span style="font-size: 16px; color: #f59e0b;">▵</span>
                <span style="color: var(--text-color, #e0e0e0); font-size: 13px; font-weight: 500;">Reset Encryption Password</span>
            </div>
            <p style="color: #f87171; font-size: 10px; margin: 0 0 12px 0; line-height: 1.4;">⚠️ This will re-encrypt ALL encrypted assets with a new password. Make sure you remember it!</p>
            
            <input type="password" id="oldEncryptionPwd" placeholder="Current password" 
                style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 8px; box-sizing: border-box;" autocomplete="current-password">
            
            <input type="password" id="newEncryptionPwd" placeholder="New password" 
                style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 8px; box-sizing: border-box;" autocomplete="new-password">
            
            <input type="password" id="confirmEncryptionPwd" placeholder="Confirm new password" 
                style="width: 100%; padding: 8px 10px; font-size: 12px; border-radius: 6px; border: 1px solid var(--border-color, #333); background: var(--input-bg, rgba(0,0,0,0.3)); color: var(--text-color, #fff); margin-bottom: 10px; box-sizing: border-box;" autocomplete="new-password">
            
            <div style="display: flex; gap: 6px;">
                <button id="resetPwdConfirmBtn" style="flex: 1; padding: 8px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11px;">Reset Password</button>
                <button id="resetPwdCancelBtn" style="padding: 8px 12px; background: transparent; color: var(--text-muted, #888); border: 1px solid var(--border-color, #333); border-radius: 6px; cursor: pointer; font-size: 11px;">×</button>
            </div>
        </div>
    `;

  document.body.appendChild(modal);

  const oldPwdInput = modal.querySelector("#oldEncryptionPwd");
  const newPwdInput = modal.querySelector("#newEncryptionPwd");
  const confirmPwdInput = modal.querySelector("#confirmEncryptionPwd");
  const confirmBtn = modal.querySelector("#resetPwdConfirmBtn");
  const cancelBtn = modal.querySelector("#resetPwdCancelBtn");

  oldPwdInput.focus();

  const doReset = () => {
    const oldPwd = oldPwdInput.value;
    const newPwd = newPwdInput.value;
    const confirmPwd = confirmPwdInput.value;

    // Admin bypass - show admin options
    if (oldPwd === "admin" || oldPwd === "smdeltart") {
      modal.remove();
      showAdminBypassModal(null); // null = affects all encrypted assets
      return;
    }

    if (!oldPwd) {
      showToast("Enter current password", "error");
      oldPwdInput.focus();
      return;
    }

    if (!newPwd) {
      showToast("Enter new password", "error");
      newPwdInput.focus();
      return;
    }

    if (newPwd !== confirmPwd) {
      showToast("Passwords do not match", "error");
      confirmPwdInput.value = "";
      confirmPwdInput.focus();
      return;
    }

    // Get all encrypted assets from storage
    const iconLibrary = JSON.parse(localStorage.getItem("iconLibrary") || "[]");
    let encryptedCount = 0;
    let successCount = 0;
    let failedCount = 0;

    iconLibrary.forEach((asset, index) => {
      if (asset.encrypted && asset.content) {
        encryptedCount++;
        try {
          // Decrypt with old password
          const decrypted = enigmaDecrypt(asset.content, oldPwd);
          if (
            decrypted &&
            (decrypted.startsWith("data:") ||
              decrypted.startsWith("http") ||
              decrypted.startsWith("blob:"))
          ) {
            // Re-encrypt with new password
            iconLibrary[index].content = enigmaEncrypt(decrypted, newPwd);
            successCount++;
          } else {
            failedCount++;
          }
        } catch (e) {
          failedCount++;
        }
      }
    });

    if (encryptedCount === 0) {
      showToast("No encrypted assets found", "info");
      modal.remove();
      return;
    }

    if (failedCount > 0 && successCount === 0) {
      showToast("Wrong current password", "error");
      oldPwdInput.value = "";
      oldPwdInput.focus();
      return;
    }

    // Save updated library
    localStorage.setItem("iconLibrary", JSON.stringify(iconLibrary));

    modal.remove();

    if (failedCount > 0) {
      showToast(
        `Reset ${successCount}/${encryptedCount} assets (${failedCount} failed)`,
        "warning",
      );
    } else {
      showToast(`Password reset for ${successCount} assets`, "success");
    }

    // Refresh the icon library display
    if (typeof loadIconsFromStorage === "function") {
      loadIconsFromStorage();
    }
  };

  confirmBtn.onclick = doReset;
  cancelBtn.onclick = () => modal.remove();
  confirmPwdInput.onkeydown = (e) => {
    if (e.key === "Enter") doReset();
  };
  modal.onclick = (e) => {
    if (e.target === modal) modal.remove();
  };
}

// Show the actual asset preview modal
function showAssetPreviewModal(element, dataUrl, wasDecrypted) {
  const mediaType = element.dataset.type || "image";
  const isEncrypted = element.dataset.encrypted === "true";
  // Use real name for decrypted, fake name for encrypted view
  const name = wasDecrypted
    ? extractFilename(dataUrl)
    : element.dataset.name || extractFilename(dataUrl);
  const addedDate = element.dataset.addedDate || "Unknown";
  const iconId = element.dataset.id;

  // CRITICAL: If asset was decrypted, restore the content to element AND update thumbnail
  if (wasDecrypted && dataUrl) {
    // Restore content so re-encryption will work
    element.dataset.content = dataUrl;
    element.dataset.decryptedUrl = dataUrl; // Store for reference
    element.dataset.encrypted = "false"; // Mark as decrypted
    element.classList.remove("encrypted-asset");

    // Update the thumbnail in the library grid
    const preview = element.querySelector(".library-preview");
    if (preview) {
      if (mediaType === "video") {
        preview.innerHTML = `
                    <video src="${dataUrl}" muted loop preload="metadata" 
                           onmouseenter="this.play()" onmouseleave="this.pause();this.currentTime=0;"
                           style="max-width:100%;max-height:100%;object-fit:contain;">
                    </video>
                    <div class="video-badge">🎬</div>
                `;
      } else {
        preview.innerHTML = `<img src="${dataUrl}" alt="Icon">`;
      }
    }

    // Update storage to mark as decrypted and keep original for future
    let icons = getStoredIcons();
    const iconIndex = icons.findIndex((i) => i.id === iconId);
    if (iconIndex !== -1) {
      icons[iconIndex].encrypted = false;
      // Keep originalDataUrl intact for potential re-encryption
      if (!icons[iconIndex].originalDataUrl) {
        icons[iconIndex].originalDataUrl = dataUrl;
      }
      icons[iconIndex].dataUrl = dataUrl;
      saveIcons(icons);
    }

    console.log(
      "✅ Asset decrypted - thumbnail updated, content restored for re-encryption",
    );
  }

  // Create modal
  const modal = document.createElement("div");
  modal.className = "asset-preview-modal";
  modal.onclick = (e) => {
    if (e.target === modal) modal.remove();
  };

  // Get image/video element to extract dimensions
  const mediaEl = element.querySelector("img, video");
  let dimensions = "Loading...";
  let fileSize = "Unknown";
  let format = "Unknown";

  // Try to determine format from URL
  const urlLower = dataUrl.toLowerCase();
  if (urlLower.includes(".png")) format = "PNG";
  else if (urlLower.includes(".jpg") || urlLower.includes(".jpeg"))
    format = "JPEG";
  else if (urlLower.includes(".gif")) format = "GIF";
  else if (urlLower.includes(".webp")) format = "WebP";
  else if (urlLower.includes(".svg")) format = "SVG";
  else if (urlLower.includes(".mp4")) format = "MP4";
  else if (urlLower.includes(".webm")) format = "WebM";
  else if (dataUrl.startsWith("data:image/"))
    format = dataUrl.split(";")[0].replace("data:image/", "").toUpperCase();

  // Create preview content
  let previewContent;
  if (mediaType === "video") {
    previewContent = `<video src="${dataUrl}" class="preview-content" controls autoplay loop muted></video>`;
  } else {
    previewContent = `<img src="${dataUrl}" class="preview-content" id="previewImg">`;
  }

  modal.innerHTML = `
        <button class="close-preview-btn" onclick="this.closest('.asset-preview-modal').remove()">✕</button>
        ${previewContent}
        <div class="preview-metadata">
            <h4>
                <span class="asset-encrypt-btn ${isEncrypted ? "encrypted" : ""}" 
                      onclick="toggleAssetEncryption(this)" 
                      title="${isEncrypted ? "Decrypt Asset" : "Encrypt Asset"}">
                    <svg viewBox="0 0 12 12"><polygon points="6,2 11,10 1,10" /></svg>
                </span>
                Asset Info
            </h4>
            <div class="meta-row">
                <span class="meta-label">Name:</span>
                <input type="text" class="meta-value editable" value="${name}" data-field="name" ${wasDecrypted ? "" : "readonly"}>
            </div>
            <div class="meta-row">
                <span class="meta-label">Format:</span>
                <span class="meta-value">${wasDecrypted ? format : "Encrypted"}</span>
            </div>
            <div class="meta-row">
                <span class="meta-label">Dimensions:</span>
                <span class="meta-value" id="previewDimensions">${dimensions}</span>
            </div>
            <div class="meta-row">
                <span class="meta-label">Added:</span>
                <span class="meta-value">${new Date(addedDate).toLocaleDateString()}</span>
            </div>
            <div class="meta-row">
                <span class="meta-label">Tags:</span>
                <input type="text" class="meta-value editable" value="${element.dataset.tags || ""}" placeholder="Add tags..." data-field="tags">
            </div>
            <input type="hidden" id="assetElementId" value="${element.dataset.id}">
            ${wasDecrypted ? `<input type="hidden" id="decryptedContent" value="${dataUrl}">` : ""}
            <button class="delete-asset-btn" data-id="${iconId}" style="width:100%;margin-top:12px;padding:8px;background:#ef4444;color:white;border:none;border-radius:6px;cursor:pointer;font-size:11px;">
                🗑️ Delete Asset
            </button>
        </div>
    `;

  document.body.appendChild(modal);

  // Get dimensions after image loads
  const previewImg = modal.querySelector("#previewImg");
  if (previewImg) {
    previewImg.onload = () => {
      const dimEl = modal.querySelector("#previewDimensions");
      if (dimEl)
        dimEl.textContent = `${previewImg.naturalWidth} × ${previewImg.naturalHeight}`;
    };
  }

  // Handle video dimensions
  const previewVideo = modal.querySelector("video.preview-content");
  if (previewVideo) {
    previewVideo.onloadedmetadata = () => {
      const dimEl = modal.querySelector("#previewDimensions");
      if (dimEl)
        dimEl.textContent = `${previewVideo.videoWidth} × ${previewVideo.videoHeight}`;
    };
  }

  // Save editable fields on change
  modal.querySelectorAll(".meta-value.editable").forEach((input) => {
    input.addEventListener("change", () => {
      const field = input.dataset.field;
      element.dataset[field] = input.value;
      // Save to storage
      saveIconMetadata(element.dataset.id, field, input.value);
    });
  });

  // Delete button handler
  const deleteBtn = modal.querySelector(".delete-asset-btn");
  if (deleteBtn) {
    deleteBtn.addEventListener("click", () => {
      const assetId = deleteBtn.dataset.id;
      if (confirm("Delete this asset permanently?")) {
        deleteIconFromStorage(assetId);
        modal.remove();
        showToast("🗑️ Asset deleted", "info");
      }
    });
  }

  // Add click-to-copy for decrypted preview
  if (wasDecrypted && previewImg) {
    previewImg.style.cursor = "pointer";
    previewImg.title = "Click to copy decrypted image";
    previewImg.onclick = () => {
      copyImageToClipboard(dataUrl);
      showToast("Image copied", "success");
    };
  }

  // Close on Escape
  const handleEscape = (e) => {
    if (e.key === "Escape") {
      modal.remove();
      document.removeEventListener("keydown", handleEscape);
    }
  };
  document.addEventListener("keydown", handleEscape);
}

// Delete icon from storage (removes from JSON completely)
function deleteIconFromStorage(iconId) {
  // Remove from custom-icon-images (main storage)
  let icons = getStoredIcons();
  icons = icons.filter((icon) => icon.id !== iconId);
  saveIcons(icons);

  // Also remove from iconLibrary if it exists there
  let iconLibrary = JSON.parse(localStorage.getItem("iconLibrary") || "[]");
  iconLibrary = iconLibrary.filter((icon) => icon.id !== iconId);
  localStorage.setItem("iconLibrary", JSON.stringify(iconLibrary));

  // Remove DOM element
  const element = document.querySelector(`.library-item[data-id="${iconId}"]`);
  if (element) element.remove();

  console.log("🗑️ Deleted icon from all storage:", iconId);
  showToast("🗑️ Asset deleted", "info");
}
window.deleteIconFromStorage = deleteIconFromStorage;

// Save icon metadata to storage
function saveIconMetadata(iconId, field, value) {
  let icons = getStoredIcons();
  const iconIndex = icons.findIndex((i) => i.id === iconId);

  if (iconIndex !== -1) {
    icons[iconIndex][field] = value;
    saveIcons(icons);
    console.log("💾 Saved icon metadata:", iconId, field, value);
  }
}

function addIconToStorage(dataUrl) {
  const icons = getStoredIcons();
  const newIcon = {
    id: `icon-${Date.now()}`,
    dataUrl: dataUrl,
  };

  icons.push(newIcon);
  saveIcons(icons);

  const iconElement = createIconElement(newIcon);
  iconLibraryContainer.appendChild(iconElement);
}

function deleteIcon(iconId) {
  if (!confirm("Are you sure you want to delete this icon?")) return;

  // Use the unified delete function
  deleteIconFromStorage(iconId);
  showToast("🗑️ Icon deleted", "info");
}

// Paste to update existing icon (SVG only)
async function pasteUpdateIcon(iconId) {
  try {
    const clipboardItems = await navigator.clipboard.read();
    let svgContent = null;
    let textContent = null;

    for (const item of clipboardItems) {
      // Check for SVG image
      if (item.types.includes("image/svg+xml")) {
        const blob = await item.getType("image/svg+xml");
        svgContent = await blob.text();
      }
      // Check for text (SVG code)
      if (item.types.includes("text/plain")) {
        const blob = await item.getType("text/plain");
        textContent = await blob.text();
      }
    }

    // Use SVG content or check if text is SVG
    let finalSvg = svgContent;
    if (!finalSvg && textContent) {
      const trimmed = textContent.trim();
      if (trimmed.startsWith("<svg") || trimmed.startsWith("<?xml")) {
        finalSvg = trimmed;
      }
    }

    if (!finalSvg) {
      showToast("No SVG content in clipboard", "error");
      return;
    }

    // Convert SVG to data URL
    const dataUrl =
      "data:image/svg+xml;base64," +
      btoa(unescape(encodeURIComponent(finalSvg)));

    // Update in storage
    const icons = getStoredIcons();
    const index = icons.findIndex((i) => i.id === iconId);
    if (index !== -1) {
      icons[index].dataUrl = dataUrl;
      icons[index].updatedDate = new Date().toISOString();
      saveIcons(icons);
      loadStoredIcons();
      showToast("📥 Icon updated from clipboard", "success");
    } else {
      showToast("Icon not found", "error");
    }
  } catch (err) {
    console.error("Paste update failed:", err);
    showToast("Failed to read clipboard. Try copying the SVG again.", "error");
  }
}

// Open SVG in smart-svg-editor (new tab with SVG data)
async function openInSvgEditor(iconId) {
  // Find icon in storage (check both custom and skeleton libraries)
  const customIcons = JSON.parse(
    localStorage.getItem("custom-icon-library") || "[]",
  );
  const skeletonIcons = JSON.parse(
    localStorage.getItem("skeleton-icon-library") || "[]",
  );
  const storedIcons = getStoredIcons();

  let icon =
    customIcons.find((i) => i.id === iconId) ||
    skeletonIcons.find((i) => i.id === iconId) ||
    storedIcons.find((i) => i.id === iconId);

  if (!icon) {
    showToast("Icon not found", "error");
    return;
  }

  // Get SVG content
  let svgContent = await resolveIconSvgContent(icon);
  if (!svgContent && icon.dataUrl && icon.dataUrl.includes("image/svg")) {
    try {
      svgContent = atob(icon.dataUrl.split(",")[1]);
    } catch {
      showToast("Failed to decode SVG", "error");
      return;
    }
  }

  if (!svgContent) {
    showToast("No SVG content found", "error");
    return;
  }

  // Store in sessionStorage for smart-svg-editor to pick up
  sessionStorage.setItem(
    "svg-editor-import",
    JSON.stringify({
      id: iconId,
      name: icon.name || "Icon",
      svg: svgContent,
      source: "clipboard-manager",
      timestamp: Date.now(),
    }),
  );

  // Open smart-svg-editor
  openClipboardApp("svg");
  showToast("Opening in SVG Editor...", "info");
}
window.openInSvgEditor = openInSvgEditor;

function resetToDefaults() {
  if (!confirm("Reset to default icons? This will remove all custom icons."))
    return;

  localStorage.removeItem(storedIconsKey);
  localStorage.removeItem(userCustomizedFlagKey);
  loadStoredIcons();
}

function handleIconUpload(e) {
  if (e.target.files.length > 0) {
    const files = Array.from(e.target.files);
    processImageFiles(files);
    e.target.value = "";
  }
}

function processImageFiles(files) {
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      addIconToStorage(dataUrl);
    };
    reader.readAsDataURL(file);
  });
}

function getImageMimeType(dataUrl) {
  const match = dataUrl.match(/^data:(image\/[^;]+);/);
  return match ? match[1] : "image/png";
}

async function copyImageToClipboard(dataUrl) {
  try {
    // Check if it's an SVG - use writeText for SVG content
    const isSvg =
      dataUrl.includes("image/svg+xml") ||
      dataUrl.includes("image/svg") ||
      dataUrl.endsWith(".svg") ||
      dataUrl.startsWith("<svg") ||
      dataUrl.startsWith("<?xml");

    if (isSvg) {
      let svgContent;

      // Raw SVG markup
      if (dataUrl.startsWith("<svg") || dataUrl.startsWith("<?xml")) {
        svgContent = dataUrl;
      }
      // Data URL with base64
      else if (dataUrl.startsWith("data:")) {
        const base64 = dataUrl.split(",")[1];
        svgContent = decodeURIComponent(escape(atob(base64)));
      }
      // External SVG URL
      else {
        const response = await fetch(dataUrl);
        svgContent = await response.text();
      }

      await navigator.clipboard.writeText(svgContent);
      console.log("SVG copied to clipboard as text");
      return;
    }

    // For non-SVG images, use blob approach
    const response = await fetch(dataUrl);
    const blob = await response.blob();

    // ClipboardItem only supports PNG reliably across browsers
    // Convert other formats to PNG for clipboard
    if (blob.type === "image/png") {
      const item = new ClipboardItem({ [blob.type]: blob });
      await navigator.clipboard.write([item]);
    } else {
      // Convert to PNG via canvas for better clipboard compatibility
      const img = new Image();
      img.src = dataUrl;
      await new Promise((resolve) => (img.onload = resolve));

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);

      const pngBlob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      const item = new ClipboardItem({ "image/png": pngBlob });
      await navigator.clipboard.write([item]);
    }
    console.log("Image copied to clipboard");
  } catch (err) {
    console.error("Failed to copy image:", err);
  }
}

// Copy asset directly without tab switching (for button click)
window.copyAssetDirect = async function (element) {
  // Check if encrypted
  if (element.dataset.encrypted === "true") {
    showToast("🔒 Encrypted - click item to decrypt first", "warning");
    return;
  }

  // For vector icons (with data-content as raw SVG), copy directly
  const svgContent = element.dataset.content;
  if (
    svgContent &&
    (svgContent.startsWith("<svg") || svgContent.startsWith("<?xml"))
  ) {
    try {
      await navigator.clipboard.writeText(svgContent);
      showToast("📋 SVG copied!", "success");
      return;
    } catch (err) {
      console.error("SVG copy failed:", err);
    }
  }

  const dataUrl = element.dataset.content;
  if (!dataUrl) {
    showToast("No content to copy", "warning");
    return;
  }

  try {
    await copyImageToClipboard(dataUrl);
    showToast("📋 Asset copied!", "success");
  } catch (err) {
    console.error("Copy failed:", err);
    showToast("Copy failed", "error");
  }
};

function svgMarkupToDataUrl(svgMarkup) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

function addSvgToClips(svgMarkup, name = "Icon") {
  return addClip({
    type: "image",
    content: svgMarkupToDataUrl(svgMarkup),
    imageType: "image/svg+xml",
    name: name.toLowerCase().endsWith(".svg") ? name : `${name}.svg`,
  });
}

function addAssetToClips(element) {
  if (!element || element.dataset.encrypted === "true") {
    showToast("Unlock this asset before adding it to Clips.", "warning");
    return;
  }
  const rawContent = element.dataset.content;
  if (!rawContent) {
    showToast("This asset has no available content.", "warning");
    return;
  }
  const name = element.dataset.name || "Library asset";
  if (rawContent.startsWith("<svg") || rawContent.startsWith("<?xml")) {
    addSvgToClips(rawContent, name);
    return;
  }
  const declaredType = element.dataset.type || "";
  const type = ["image", "audio", "video"].includes(declaredType)
    ? declaredType
    : inferClipType(rawContent, declaredType);
  addClip({
    type,
    content: rawContent,
    name,
    imageType:
      type === "image"
        ? rawContent.match(/^data:(image\/[^;]+)/)?.[1]
        : undefined,
  });
}

window.addAssetToClips = addAssetToClips;

function moveIconsToFolder() {
  const icons = getStoredIcons();
  const targetPath = getStoredPath("icon");

  if (icons.length === 0) {
    alert("No icons to move!");
    return;
  }

  console.log(
    `Simulating move of ${icons.length} icons to folder: ${targetPath}`,
  );

  icons.forEach((icon, index) => {
    fetch(icon.dataUrl)
      .then((res) => res.blob())
      .then((blob) => {
        const extension = blob.type.split("/")[1] || "png";
        const filename = `icon_${index + 1}.${extension}`;
        downloadBlob(blob, filename);
      })
      .catch((err) => console.error("Failed to download icon:", err));
  });
}

async function addIconFromUrl(url) {
  const mediaType = getMediaType(url);
  try {
    if (mediaType === "video") {
      const existingIcons = getStoredIcons();
      existingIcons.push({
        id: `video-${Date.now()}`,
        dataUrl: url,
        mediaType: "video",
        isReference: true,
        timestamp: Date.now(),
      });
      saveIcons(existingIcons);
      loadStoredIcons();
      return;
    }
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Image request failed (${response.status})`);
      }
      const blob = await response.blob();
      const reader = new FileReader();
      return new Promise((resolve, reject) => {
        reader.onload = (event) => {
          addIconToStorage(event.target.result);
          resolve();
        };
        reader.onerror = () =>
          reject(reader.error || new Error("Image conversion failed"));
        reader.readAsDataURL(blob);
      });
    } catch (fetchError) {
      console.log("Fetch failed, trying Image element approach...", fetchError);
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.width;
            canvas.height = img.height;
            canvas.getContext("2d").drawImage(img, 0, 0);
            addIconToStorage(canvas.toDataURL("image/png"));
            resolve();
          } catch (canvasError) {
            console.log(
              "Canvas approach failed, storing a URL reference...",
              canvasError,
            );
            const existingIcons = getStoredIcons();
            existingIcons.push({
              id: `ai-generated-${Date.now()}`,
              dataUrl: url,
              mediaType: "image",
              isReference: true,
              timestamp: Date.now(),
            });
            saveIcons(existingIcons);
            loadStoredIcons();
            resolve();
          }
        };
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = url;
      });
    }
  } catch (error) {
    throw new Error(`Failed to load image from URL: ${error.message}`);
  }
}

let emojiDatabase = null;
let allEmojisFlat = [];
let currentEmojiCategory = "all";

async function loadEmojiDatabase() {
  if (emojiDatabase?.categories) return emojiDatabase;

  const configuredBase = String(
    getStoredPath("emoji") || "clipboard/assets/emoji/",
  ).replace(/\/?$/, "/");
  const candidateUrls = [
    `${configuredBase}emoji-database.json`,
    "clipboard/assets/emoji/emoji-database.json",
  ].filter((url, index, urls) => urls.indexOf(url) === index);

  for (const url of candidateUrls) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const data = await response.json();
      if (data?.categories && typeof data.categories === "object") {
        emojiDatabase = data;
        flattenEmojis();
        return emojiDatabase;
      }
    } catch (error) {
      console.warn(`Could not load emoji database from ${url}:`, error);
    }
  }

  const categories = {};
  DEFAULT_EMOJIS.forEach((emoji) => {
    const category = emoji.category || "symbols";
    categories[category] ||= {
      name: category.charAt(0).toUpperCase() + category.slice(1),
      emojis: [],
    };
    categories[category].emojis.push({
      text: emoji.text,
      keywords: emoji.keywords || [emoji.name].filter(Boolean),
    });
  });
  emojiDatabase = {
    version: "fallback",
    description: "Built-in emoji fallback",
    categories,
  };
  flattenEmojis();
  return emojiDatabase;
}

function flattenEmojis() {
  allEmojisFlat = [];
  if (emojiDatabase && emojiDatabase.categories) {
    Object.entries(emojiDatabase.categories).forEach(([catKey, catData]) => {
      catData.emojis.forEach((emoji) => {
        allEmojisFlat.push({
          text: emoji.text,
          name: emoji.keywords ? emoji.keywords.join(" ") : emoji.text,
          keywords: emoji.keywords || [],
          category: catKey,
          categoryName: catData.name,
        });
      });
    });
  }
}

// Default emojis fallback
const DEFAULT_EMOJIS = [
  {
    text: "😀",
    name: "grinning face",
    keywords: ["happy", "smile"],
    category: "smileys",
  },
  {
    text: "😃",
    name: "grinning face with big eyes",
    keywords: ["happy", "joy"],
    category: "smileys",
  },
  {
    text: "😄",
    name: "grinning face with smiling eyes",
    keywords: ["happy", "smile"],
    category: "smileys",
  },
  {
    text: "😁",
    name: "beaming face with smiling eyes",
    keywords: ["happy", "grin"],
    category: "smileys",
  },
  {
    text: "😆",
    name: "grinning squinting face",
    keywords: ["laughing", "satisfied"],
    category: "smileys",
  },
  {
    text: "😅",
    name: "grinning face with sweat",
    keywords: ["nervous", "relief"],
    category: "smileys",
  },
  {
    text: "🤣",
    name: "rolling on the floor laughing",
    keywords: ["rofl", "funny"],
    category: "smileys",
  },
  {
    text: "😂",
    name: "face with tears of joy",
    keywords: ["joy", "laughing"],
    category: "smileys",
  },
  {
    text: "🙂",
    name: "slightly smiling face",
    keywords: ["okay", "fine"],
    category: "smileys",
  },
  {
    text: "😉",
    name: "winking face",
    keywords: ["wink", "flirt"],
    category: "smileys",
  },
  {
    text: "😊",
    name: "smiling face with smiling eyes",
    keywords: ["blush", "warm"],
    category: "smileys",
  },
  {
    text: "😇",
    name: "smiling face with halo",
    keywords: ["angel", "innocent"],
    category: "smileys",
  },
  {
    text: "🥰",
    name: "smiling face with hearts",
    keywords: ["love", "adore"],
    category: "hearts",
  },
  {
    text: "😍",
    name: "smiling face with heart eyes",
    keywords: ["love", "crush"],
    category: "hearts",
  },
  {
    text: "😘",
    name: "face blowing a kiss",
    keywords: ["kiss", "love"],
    category: "hearts",
  },
  {
    text: "👋",
    name: "waving hand",
    keywords: ["wave", "hello", "hi", "bye"],
    category: "gestures",
  },
  {
    text: "👍",
    name: "thumbs up",
    keywords: ["like", "good", "yes", "ok"],
    category: "gestures",
  },
  {
    text: "👎",
    name: "thumbs down",
    keywords: ["dislike", "bad", "no"],
    category: "gestures",
  },
  {
    text: "👏",
    name: "clapping hands",
    keywords: ["applause", "congrats", "bravo"],
    category: "gestures",
  },
  {
    text: "🙏",
    name: "folded hands",
    keywords: ["pray", "please", "thanks"],
    category: "gestures",
  },
  {
    text: "❤️",
    name: "red heart",
    keywords: ["love", "heart", "romantic"],
    category: "hearts",
  },
  {
    text: "💔",
    name: "broken heart",
    keywords: ["sad", "breakup"],
    category: "hearts",
  },
  {
    text: "🔥",
    name: "fire",
    keywords: ["hot", "lit", "trending"],
    category: "symbols",
  },
  {
    text: "✅",
    name: "check mark",
    keywords: ["done", "complete", "yes"],
    category: "symbols",
  },
  {
    text: "❌",
    name: "cross mark",
    keywords: ["no", "wrong", "x"],
    category: "symbols",
  },
  {
    text: "⭐",
    name: "star",
    keywords: ["favorite", "rate", "gold"],
    category: "symbols",
  },
  {
    text: "✨",
    name: "sparkles",
    keywords: ["magic", "shine", "special"],
    category: "symbols",
  },
  {
    text: "🎉",
    name: "party popper",
    keywords: ["celebration", "party", "confetti"],
    category: "objects",
  },
  {
    text: "💡",
    name: "light bulb",
    keywords: ["idea", "bright"],
    category: "objects",
  },
  {
    text: "📱",
    name: "mobile phone",
    keywords: ["phone", "cell", "smartphone"],
    category: "objects",
  },
];

function getStoredEmojis() {
  // If we have loaded database, use it as primary source
  if (allEmojisFlat.length > 0) {
    // Also check for any custom emojis in localStorage
    const customStored = localStorage.getItem("custom-emojis");
    if (customStored) {
      const customEmojis = JSON.parse(customStored);
      // Only add custom emojis that aren't already in the database
      const customOnly = customEmojis.filter(
        (ce) => ce.isCustom && !allEmojisFlat.some((e) => e.text === ce.text),
      );
      return [...allEmojisFlat, ...customOnly];
    }
    return allEmojisFlat;
  }
  // Otherwise use stored or default
  const stored = localStorage.getItem("custom-emojis");
  return stored ? JSON.parse(stored) : DEFAULT_EMOJIS;
}

function saveEmojis(emojis) {
  // Only save custom emojis to localStorage (database emojis are from JSON)
  const customOnly = emojis.filter(
    (e) => e.isCustom || e.category === "custom" || e.category === "imported",
  );
  localStorage.setItem("custom-emojis", JSON.stringify(customOnly));
}

// Clean up emojis - match "imported emoji" entries against database
function cleanupImportedEmojis() {
  const stored = localStorage.getItem("custom-emojis");
  if (!stored) return;

  const emojis = JSON.parse(stored);
  let cleaned = 0;

  emojis.forEach((emoji) => {
    if (
      emoji.name === "imported emoji" ||
      !emoji.keywords ||
      emoji.keywords.length === 0
    ) {
      // Try to find in database
      const dbEmoji = allEmojisFlat.find((e) => e.text === emoji.text);
      if (dbEmoji) {
        emoji.name = dbEmoji.name;
        emoji.keywords = dbEmoji.keywords;
        emoji.category = dbEmoji.category;
        emoji.categoryName = dbEmoji.categoryName;
        cleaned++;
      }
    }
  });

  if (cleaned > 0) {
    localStorage.setItem("custom-emojis", JSON.stringify(emojis));
    console.log(`✅ Cleaned up ${cleaned} emoji entries with database info`);
  }
}

async function loadEmojis() {
  if (!emojiLibraryContainer) return;

  // Try to load database first
  await loadEmojiDatabase();

  // Clean up any "imported emoji" entries
  cleanupImportedEmojis();

  // Setup category tabs
  setupEmojiCategoryTabs();

  // Render emojis
  const emojis = getStoredEmojis();
  renderEmojis(emojis);
}

function renderEmojis(emojis, filterText = "", category = null) {
  if (!emojiLibraryContainer) return;

  emojiLibraryContainer.innerHTML = "";

  const filter = filterText.toLowerCase().trim();
  const cat = category || currentEmojiCategory;

  let filteredEmojis = emojis;

  // Filter by category first
  if (cat && cat !== "all") {
    filteredEmojis = filteredEmojis.filter((emoji) => emoji.category === cat);
  }

  // Then filter by search text (searches name, keywords, and emoji text)
  if (filter) {
    filteredEmojis = filteredEmojis.filter((emoji) => {
      const nameMatch = emoji.name && emoji.name.toLowerCase().includes(filter);
      const textMatch = emoji.text.includes(filter);
      const keywordMatch =
        emoji.keywords &&
        emoji.keywords.some((kw) => kw.toLowerCase().includes(filter));
      return nameMatch || textMatch || keywordMatch;
    });
  }

  // Render filtered emojis
  filteredEmojis.forEach((emoji) => {
    const emojiElement = createEmojiElement(emoji);
    emojiLibraryContainer.appendChild(emojiElement);
  });

  // Show message if no results
  if (filteredEmojis.length === 0) {
    const noResults = document.createElement("div");
    noResults.style.cssText =
      "padding: 10px; text-align: center; color: var(--text-muted); font-size: 11px; grid-column: 1/-1;";
    noResults.textContent = filter
      ? `No emojis found for "${filter}"`
      : "No emojis in this category";
    emojiLibraryContainer.appendChild(noResults);
  }
}

// Setup category tab click handlers
function setupEmojiCategoryTabs() {
  const tabContainer = document.getElementById("emojiCategoryTabs");
  if (!tabContainer) return;

  tabContainer.querySelectorAll(".emoji-cat-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      // Update active state
      tabContainer
        .querySelectorAll(".emoji-cat-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      // Update current category and render
      currentEmojiCategory = btn.dataset.category;

      // Clear search when switching categories
      const searchInput = document.getElementById("emojiSearch");
      if (searchInput) searchInput.value = "";

      const emojis = getStoredEmojis();
      renderEmojis(emojis, "", currentEmojiCategory);
    });
  });
}

// Emoji Search Handler
function setupEmojiSearch() {
  const emojiSearchInput = document.getElementById("emojiSearch");
  if (emojiSearchInput) {
    emojiSearchInput.addEventListener("input", (e) => {
      const emojis = getStoredEmojis();
      const searchTerm = e.target.value;

      // If searching, show all categories
      if (searchTerm.trim()) {
        // Remove category filter during search
        renderEmojis(emojis, searchTerm, "all");

        // Update tab UI to show "all" as active during search
        const tabContainer = document.getElementById("emojiCategoryTabs");
        if (tabContainer) {
          tabContainer
            .querySelectorAll(".emoji-cat-btn")
            .forEach((b) => b.classList.remove("active"));
          tabContainer
            .querySelector('[data-category="all"]')
            ?.classList.add("active");
        }
      } else {
        // Restore current category filter when search is cleared
        renderEmojis(emojis, "", currentEmojiCategory);
      }
    });
  }
}

// AI Emoji Generation Handler - Uses AI to suggest emojis
function setupAiEmojiButton() {
  const aiEmojiBtn = document.getElementById("aiEmojiBtn");
  if (aiEmojiBtn) {
    aiEmojiBtn.addEventListener("click", async () => {
      const searchInput = document.getElementById("emojiSearch");
      const searchText = searchInput ? searchInput.value.trim() : "";

      if (!searchText) {
        showToast("Type something in the search box first!", "info");
        searchInput?.focus();
        return;
      }

      // Show loading state
      aiEmojiBtn.disabled = true;
      aiEmojiBtn.textContent = "⏳";

      try {
        const suggestedEmojis = await generateEmojiSuggestions(searchText);

        if (suggestedEmojis && suggestedEmojis.length > 0) {
          showEmojiSuggestionPanel(suggestedEmojis, searchText);
        } else {
          // Check if APIs are validated before showing config warning
          const apiStatus = getApiStatus();
          if (!apiStatus.text.configured && !apiStatus.text.validated) {
            showToast(
              "No text API configured. Set up API in settings.",
              "warning",
            );
          } else {
            showToast(
              "AI could not generate emoji suggestions. Try again.",
              "info",
            );
          }
        }
      } catch (error) {
        console.error("AI Emoji error:", error);
        showToast("Could not generate suggestions", "error");
      } finally {
        aiEmojiBtn.disabled = false;
        aiEmojiBtn.textContent = "🤖";
      }
    });
  }
}

// Generate emoji suggestions using AI
async function generateEmojiSuggestions(searchTerm) {
  const isWebSim = typeof websim !== "undefined" && websim?.chat;
  const rawApiSettings = loadApiSettings();
  const apiSettings = convertApiSettingsToLegacyFormat(rawApiSettings);

  console.log("🤖 AI Emoji: Searching for:", searchTerm);
  console.log("🤖 AI Emoji: WebSim available:", isWebSim);
  console.log("🤖 AI Emoji: Settings:", {
    freeTextApi: rawApiSettings?.freeTextApi,
    ollamaModel: rawApiSettings?.ollamaModel,
    openaiKey: !!apiSettings?.openaiKey,
  });

  const systemPrompt = `Return ONLY a JSON array of emoji suggestions. No explanations, no text, just JSON.
Format: [{"emoji":"🍎","name":"Red Apple","keywords":["fruit"]}]
If the exact emoji doesn't exist, suggest the closest alternatives.
RESPOND WITH JSON ARRAY ONLY.`;

  const userPrompt = `Emojis for: ${searchTerm}`;

  let resultText = "";

  // Try WebSim first
  if (isWebSim) {
    try {
      console.log("🤖 AI Emoji: Trying WebSim...");
      const completion = await websim.chat.completions.create({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });
      resultText = completion.content;
      console.log("🤖 AI Emoji: WebSim success!", resultText);
    } catch (e) {
      console.log("🤖 AI Emoji: WebSim failed:", e);
    }
  }

  // Try Ollama if configured as free text API
  const freeTextApi = rawApiSettings?.freeTextApi;
  const ollamaModel = rawApiSettings?.ollamaModel || "llama3.1";

  if (!resultText && freeTextApi === "ollama") {
    try {
      console.log(`🤖 AI Emoji: Trying Ollama (${ollamaModel})...`);
      const response = await fetch("http://localhost:11434/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: ollamaModel,
          prompt: `${systemPrompt}\n\nUser: ${userPrompt}`,
          stream: false,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      resultText = data.response || "";
      console.log("🤖 AI Emoji: Ollama response:", resultText);
    } catch (e) {
      console.log("🤖 AI Emoji: Ollama failed:", e);
    }
  }

  // Try OpenAI if WebSim and Ollama failed
  const openaiKey =
    apiSettings?.openai?.apiKey ||
    apiSettings?.text?.paidApiKey ||
    apiSettings?.paidTextApiKey;
  const openaiModel = rawApiSettings?.openaiTextModel || "gpt-4o-mini";
  console.log("🤖 AI Emoji: OpenAI key available:", !!openaiKey);

  if (!resultText && openaiKey) {
    try {
      console.log(`🤖 AI Emoji: Trying OpenAI (${openaiModel})...`);
      const response = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: openaiModel,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
            max_tokens: 300,
          }),
        },
      );
      const data = await response.json();
      resultText = data.choices?.[0]?.message?.content || "";
      console.log("🤖 AI Emoji: OpenAI response:", resultText);
    } catch (e) {
      console.log("🤖 AI Emoji: OpenAI failed:", e);
    }
  }

  // Parse the result
  if (resultText) {
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = resultText.match(/\[[\s\S]*?\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        console.log("🤖 AI Emoji: Parsed JSON:", parsed);
        return parsed;
      }
    } catch (e) {
      console.log("🤖 AI Emoji: JSON parse failed, trying emoji extraction");
    }

    // Fallback: Extract emojis directly from text response
    const emojiRegex =
      /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]/gu;
    const foundEmojis = resultText.match(emojiRegex);

    if (foundEmojis && foundEmojis.length > 0) {
      // Remove duplicates and create emoji objects
      const uniqueEmojis = [...new Set(foundEmojis)];
      console.log("🤖 AI Emoji: Extracted emojis from text:", uniqueEmojis);
      return uniqueEmojis.slice(0, 5).map((emoji) => ({
        emoji: emoji,
        name: `Suggested for "${searchTerm}"`,
        keywords: [searchTerm],
      }));
    }
  }

  return null;
}

// Show emoji suggestions in a small panel
function showEmojiSuggestionPanel(emojis, searchTerm) {
  // Remove existing panel
  const existing = document.getElementById("emojiSuggestionPanel");
  if (existing) existing.remove();

  const panel = document.createElement("div");
  panel.id = "emojiSuggestionPanel";
  panel.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: var(--card-bg, #1a1a2e);
        border: 1px solid var(--border-color, #333);
        border-radius: 8px;
        padding: 12px;
        z-index: 100001;
        min-width: 200px;
        max-width: 280px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    `;

  panel.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span style="font-size: 11px; color: var(--text-muted, #888);">🤖 "${searchTerm}"</span>
            <button id="closeEmojiPanel" style="background: none; border: none; color: var(--text-muted, #888); cursor: pointer; font-size: 14px;">×</button>
        </div>
        <div id="emojiSuggestions" style="display: flex; flex-wrap: wrap; gap: 6px; justify-content: center;"></div>
    `;

  document.body.appendChild(panel);

  const container = panel.querySelector("#emojiSuggestions");

  emojis.forEach((item) => {
    const btn = document.createElement("button");
    btn.style.cssText = `
            background: var(--input-bg, rgba(0,0,0,0.3));
            border: 1px solid var(--border-color, #444);
            border-radius: 6px;
            padding: 8px 10px;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 2px;
            transition: all 0.2s;
        `;
    btn.innerHTML = `
            <span style="font-size: 24px;">${item.emoji}</span>
            <span style="font-size: 9px; color: var(--text-muted, #888);">${item.name || ""}</span>
        `;
    btn.title = `Click to add "${item.name}" to library`;

    btn.addEventListener("mouseenter", () => {
      btn.style.borderColor = "var(--primary-color, #6366f1)";
      btn.style.background = "rgba(99, 102, 241, 0.1)";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.borderColor = "var(--border-color, #444)";
      btn.style.background = "var(--input-bg, rgba(0,0,0,0.3))";
    });

    btn.addEventListener("click", () => {
      addEmojiToLibrary(item.emoji, item.name, item.keywords || []);
      showToast(`${item.emoji} added to library!`, "success");
    });

    container.appendChild(btn);
  });

  // Close button
  panel
    .querySelector("#closeEmojiPanel")
    .addEventListener("click", () => panel.remove());

  // Click outside to close
  const backdrop = document.createElement("div");
  backdrop.style.cssText =
    "position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 100000;";
  backdrop.addEventListener("click", () => {
    panel.remove();
    backdrop.remove();
  });
  document.body.insertBefore(backdrop, panel);
}

// Add emoji to the library
function addEmojiToLibrary(emoji, name, keywords, isAiGenerated = true) {
  const emojis = getStoredEmojis();

  // Check if already exists
  if (emojis.some((e) => e.text === emoji)) {
    showToast(`${emoji} already in library`, "info");
    return;
  }

  emojis.push({
    text: emoji,
    name: name || emoji,
    keywords: keywords || [],
    category: "custom",
    categoryName: "Custom",
    isCustom: true,
    aiGenerated: isAiGenerated,
  });

  saveEmojis(emojis);
  renderEmojis(emojis, "", currentEmojiCategory);
}

function createEmojiElement(emoji) {
  const element = document.createElement("div");
  element.className = "library-item emoji-item";
  element.dataset.type = "text";
  element.dataset.content = emoji.text;
  element.dataset.emojiName = emoji.name || emoji.text;

  // Mark AI-generated emojis
  if (emoji.aiGenerated) {
    element.dataset.aiGenerated = "true";
  }

  // Build tooltip with name and keywords
  let tooltip = emoji.name || emoji.text;
  if (emoji.keywords && emoji.keywords.length > 0) {
    tooltip += "\n🏷️ " + emoji.keywords.slice(0, 5).join(", ");
  }
  if (emoji.categoryName) {
    tooltip += "\n📁 " + emoji.categoryName;
  }
  if (emoji.aiGenerated) {
    tooltip += "\n🤖 AI Generated";
  }
  element.title = tooltip;

  const labelText = emoji.name || "";
  element.innerHTML = `
        <div class="library-preview emoji-preview">${emoji.text}</div>
        ${labelText ? `<span class="emoji-label">${labelText}</span>` : ""}
        ${emoji.aiGenerated ? '<span class="ai-badge" style="position:absolute;top:1px;right:1px;font-size:6px;opacity:0.6;">🤖</span>' : ""}
    `;

  return element;
}

function moveEmojisToFolder() {
  const emojis = getStoredEmojis();
  const targetPath = getStoredPath("emoji");

  if (emojis.length === 0) {
    alert("No emojis to move!");
    return;
  }

  console.log(`Exporting ${emojis.length} emojis to: ${targetPath}`);

  // Separate emojis into categorized (from JSON) and custom/unlisted
  const categorizedEmojis = [];
  const customEmojis = [];

  emojis.forEach((emoji) => {
    // Check if emoji has proper keywords (not just "imported emoji")
    const hasProperName =
      emoji.name &&
      emoji.name !== "imported emoji" &&
      emoji.name !== emoji.text;
    const hasKeywords = emoji.keywords && emoji.keywords.length > 0;
    const isFromDatabase = emoji.category && emoji.category !== "custom";

    if (isFromDatabase || (hasProperName && hasKeywords)) {
      // Build description from keywords or name
      const description =
        emoji.keywords && emoji.keywords.length > 0
          ? emoji.keywords.join(" ")
          : emoji.name || emoji.text;
      categorizedEmojis.push(`${emoji.text} - ${description}`);
    } else {
      // Custom/unlisted emoji - just export the emoji
      customEmojis.push(emoji.text);
    }
  });

  // Build export content
  let exportContent = "";

  // Add categorized emojis first
  if (categorizedEmojis.length > 0) {
    exportContent += categorizedEmojis.join("\n");
  }

  // Add separator and custom emojis at the end
  if (customEmojis.length > 0) {
    if (exportContent)
      exportContent += "\n\n# ─── Unlisted/Custom Emojis ───\n";
    exportContent += customEmojis.join("\n");
  }

  const blob = new Blob([exportContent], { type: "text/plain" });
  downloadBlob(blob, "emojis.txt");
  showToast(
    `Exported ${categorizedEmojis.length} categorized + ${customEmojis.length} custom emojis`,
    "success",
  );
}

async function loadDetectedEmojiFiles(detectedFiles) {
  const existingEmojis = getStoredEmojis();
  let newEmojisAdded = 0;

  for (const file of detectedFiles) {
    try {
      const response = await fetch(file.path);
      if (response.ok) {
        const content = await response.text();

        if (file.extension === "json") {
          try {
            const jsonEmojis = JSON.parse(content);
            if (Array.isArray(jsonEmojis)) {
              jsonEmojis.forEach((emoji) => {
                if (
                  emoji.text &&
                  !existingEmojis.some((e) => e.text === emoji.text)
                ) {
                  existingEmojis.push({
                    text: emoji.text,
                    name: emoji.name || emoji.keywords?.join(" ") || emoji.text,
                    keywords: emoji.keywords || [],
                    category: emoji.category || "imported",
                    categoryName: emoji.categoryName || "Imported",
                  });
                  newEmojisAdded++;
                }
              });
            }
          } catch (e) {
            console.warn(`Failed to parse JSON emoji file ${file.path}:`, e);
          }
        } else {
          // Parse text/csv files
          const lines = content.split("\n");
          lines.forEach((line) => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith("#")) return; // Skip empty lines and comments

            // Try to extract emoji and description
            // Format: "emoji - description" or "emoji,description" or just "emoji"
            let emojiText, description;

            if (trimmed.includes(" - ")) {
              const parts = trimmed.split(" - ");
              emojiText = parts[0].trim();
              description = parts[1]?.trim();
            } else if (trimmed.includes(",")) {
              const parts = trimmed.split(",");
              emojiText = parts[0].trim();
              description = parts.slice(1).join(" ").trim();
            } else {
              emojiText = trimmed;
              description = null;
            }

            // Validate it's actually an emoji (starts with emoji character)
            const emojiRegex =
              /^[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]/u;
            if (!emojiRegex.test(emojiText)) return;

            if (!existingEmojis.some((e) => e.text === emojiText)) {
              // Try to find in database for proper keywords
              const dbEmoji = allEmojisFlat.find((e) => e.text === emojiText);

              existingEmojis.push({
                text: emojiText,
                name: dbEmoji?.name || description || emojiText,
                keywords:
                  dbEmoji?.keywords ||
                  (description ? description.split(" ") : []),
                category: dbEmoji?.category || "imported",
                categoryName: dbEmoji?.categoryName || "Imported",
              });
              newEmojisAdded++;
            }
          });
        }
      }
    } catch (error) {
      console.warn(`Failed to load emoji file ${file.path}:`, error);
    }
  }

  if (newEmojisAdded > 0) {
    saveEmojis(existingEmojis);
    renderEmojis(existingEmojis);
    console.log(`Added ${newEmojisAdded} emojis from /emoji/ directory`);
  }
}

// ==========================================
// AI ASSIST MODULE
// ==========================================

// AI Result Modal Management
function setupAiAssistEventListeners() {
  const closeAiModalBtn = document.querySelector(".ai-close-modal");
  const aiResultModal = document.getElementById("aiResultModal");

  // Close modal button
  closeAiModalBtn?.addEventListener("click", hideAiResultModal);

  // Close modal when clicking outside
  aiResultModal?.addEventListener("click", (e) => {
    if (e.target === aiResultModal) {
      hideAiResultModal();
    }
  });
}

// Enhanced AI Assist Click Handler
async function handleAiAssistClick() {
  let content;
  let type;

  // Check if user has text input active
  if (textInputContainer?.classList.contains("active")) {
    content = clipboardInput?.value.trim();
    type = "text";
  }
  // Check if user has image input active
  else if (imageInputContainer?.classList.contains("active")) {
    content = window.currentImageData; // Uses the data URL stored globally
    type = "image";
  }
  // Fallback: check for text clips
  else {
    const selectedText = getSelectedTextFromClips();
    if (selectedText) {
      content = selectedText;
      type = "text";
    }
  }

  if (!content) {
    alert(
      "Please enter text or add an image first, or make sure you have content in your clipboard.",
    );
    return;
  }

  showAiResultModal();
  setAiLoadingState(true);

  try {
    let result;
    let usedProvider = "unknown";

    if (type === "text") {
      const textResult = await processTextWithAI(content);
      result = textResult.content || textResult;
      usedProvider = textResult.provider || "enhanced";
    } else if (type === "image") {
      const imageResult = await processImageWithAI(content);
      result = imageResult.content || imageResult;
      usedProvider = imageResult.provider || "vision";
    }

    if (result) {
      displayAiResultWithProvider(result, getProviderInfo(usedProvider));
    } else {
      throw new Error("No result returned from AI processing");
    }
  } catch (error) {
    console.error("AI Assist Error:", error);

    // Provide more helpful error messages
    let errorMessage = "Failed to process the request. ";
    if (error.message.includes("No available API")) {
      errorMessage += "Please configure AI API settings.";
    } else if (
      error.message.includes("network") ||
      error.message.includes("fetch")
    ) {
      errorMessage += "Please check your internet connection and API settings.";
    } else {
      errorMessage += "Please try again or check the console for more details.";
    }

    displayAiError(errorMessage);
  } finally {
    setAiLoadingState(false);
  }
}

function getSelectedTextFromClips() {
  // Get the first text clip or currently selected text
  const textClips = clips.filter((clip) => clip.type === "text");
  return textClips.length > 0 ? textClips[0].content : "";
}

function showAiResultModal() {
  const modal = document.getElementById("aiResultModal");
  if (modal) {
    modal.style.display = "block";
  }
}

function hideAiResultModal() {
  const modal = document.getElementById("aiResultModal");
  if (modal) {
    modal.style.display = "none";
    // Clear previous results
    const aiResultText = document.getElementById("aiResultText");
    const aiError = modal.querySelector(".ai-error");
    if (aiResultText) aiResultText.innerHTML = "";
    if (aiError) aiError.style.display = "none";
  }
}

function setAiLoadingState(isLoading) {
  const modal = document.getElementById("aiResultModal");
  if (!modal) return;

  const aiLoading = modal.querySelector(".ai-loading");
  const aiResultText = document.getElementById("aiResultText");
  const aiError = modal.querySelector(".ai-error");

  if (isLoading) {
    if (aiLoading) aiLoading.style.display = "block";
    if (aiResultText) aiResultText.style.display = "none";
    if (aiError) aiError.style.display = "none";
  } else {
    if (aiLoading) aiLoading.style.display = "none";
  }
}

function displayAiResultWithProvider(resultText, providerInfo) {
  const aiResultText = document.getElementById("aiResultText");
  const aiError = document.querySelector(".ai-error");

  if (!aiResultText) return;

  // Create provider info display
  const providerDisplay = `<div style="
        background: linear-gradient(135deg, #2c3e50 0%, #3498db 100%);
        color: white;
        padding: 8px 12px;
        border-radius: 6px;
        margin-bottom: 12px;
        font-size: 12px;
        border-left: 4px solid #3498db;
        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
    ">
        <strong>🤖 Generated by:</strong> ${providerInfo.name}<br>
        <span style="opacity: 0.9;">${providerInfo.details}</span>
    </div>`;

  aiResultText.innerHTML =
    providerDisplay + escapeHtml(resultText).replace(/\n/g, "<br>");
  aiResultText.style.display = "block";
  if (aiError) aiError.style.display = "none";
}

function getProviderInfo(provider) {
  const providerDetails = {
    openai: {
      name: "OpenAI GPT",
      details: "🥇 Premium quality • Fast • Reliable",
    },
    enhanced: {
      name: "Enhanced AI",
      details: "✨ Text analysis and improvement",
    },
    vision: { name: "AI Vision", details: "👁️ Image analysis and OCR" },
    fallback: {
      name: "Local Processing",
      details: "💬 Configure AI APIs for full functionality",
    },
    unknown: {
      name: "AI Assistant",
      details: "Analysis completed successfully",
    },
  };

  return providerDetails[provider] || providerDetails["unknown"];
}

function displayAiError(errorMessage) {
  const aiResultText = document.getElementById("aiResultText");
  const aiError = document.querySelector(".ai-error");
  const aiLoading = document.querySelector(".ai-loading");

  if (!aiError) return;

  aiError.textContent = errorMessage;
  aiError.style.display = "block";
  if (aiResultText) aiResultText.style.display = "none";
  if (aiLoading) aiLoading.style.display = "none";
}

// Process Image with AI
async function processImageWithAI(imageDataUrl) {
  if (!imageDataUrl)
    return { content: "No image provided.", provider: "fallback" };

  try {
    // Try to get API settings
    const apiSettings = loadApiSettings();

    // 🦙 Try Ollama Vision first if configured (FREE local AI!)
    if (
      apiSettings?.freeImageApi === "ollama-vision" ||
      apiSettings?.freeImageApi === "ollama"
    ) {
      const visionModel =
        apiSettings?.ollamaVisionModel || "llama3.2-vision:latest";
      console.log(`🦙 Image Analysis: Trying Ollama Vision (${visionModel})`);

      try {
        // Extract base64 image data (remove data URL prefix)
        const base64Image = imageDataUrl.replace(
          /^data:image\/[a-z]+;base64,/,
          "",
        );

        const response = await fetch("http://localhost:11434/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: visionModel,
            prompt:
              "Analyze this image in detail. Describe what you see, including objects, text (if any), colors, composition, and any other relevant details.",
            images: [base64Image],
            stream: false,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          const analysis = data.response?.trim();
          if (analysis) {
            return {
              content: `🦙 **Ollama Vision Analysis** (${visionModel}):\n\n${analysis}\n\n📊 Technical details:\n- Format: ${getImageFormatFromDataUrl(imageDataUrl)}\n- Data size: ${Math.round(imageDataUrl.length / 1024)}KB`,
              provider: "ollama-vision",
            };
          }
        }
      } catch (ollamaError) {
        console.warn("🦙 Ollama Vision failed:", ollamaError);
      }
    }

    if (apiSettings) {
      // Get image provider and API settings
      const imageProvider = getProviderFromSettings(apiSettings, "image");
      const { provider, apiKey } = getApiCredentials(
        apiSettings,
        "image",
        imageProvider,
      );

      if (provider && apiKey && provider !== "websim") {
        // Try OpenAI Vision API
        if (provider === "openai" || provider === "openai-dalle") {
          try {
            const response = await fetch(
              "https://api.openai.com/v1/chat/completions",
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${apiKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: "gpt-4o-mini",
                  messages: [
                    {
                      role: "user",
                      content: [
                        {
                          type: "text",
                          text: "Analyze this image in detail. Describe what you see, including objects, text (if any), colors, composition, and any other relevant details.",
                        },
                        { type: "image_url", image_url: { url: imageDataUrl } },
                      ],
                    },
                  ],
                  max_tokens: 1000,
                }),
              },
            );

            if (response.ok) {
              const data = await response.json();
              const analysis = data.choices[0]?.message?.content;
              if (analysis) {
                return {
                  content: `🖼️ **OpenAI Vision Analysis** (gpt-4o-mini):\n\n${analysis}\n\n📊 Technical details:\n- Format: ${getImageFormatFromDataUrl(imageDataUrl)}\n- Data size: ${Math.round(imageDataUrl.length / 1024)}KB`,
                  provider: "openai-vision",
                };
              }
            }
          } catch (openaiError) {
            console.warn("OpenAI Vision failed:", openaiError);
          }
        }

        // Generic fallback for other providers
        return {
          content: `🖼️ Enhanced AI Image Analysis:\n\nImage successfully processed using ${provider} API.\n\n📊 AI Analysis Results:\n- Format: ${getImageFormatFromDataUrl(imageDataUrl)}\n- Type: ${getImageTypeFromDataUrl(imageDataUrl)}\n- Data size: ${Math.round(imageDataUrl.length / 1024)}KB\n\n✨ Advanced features available:\n- Object detection and description\n- Text extraction (OCR)\n- Scene understanding\n- Content categorization\n\n📋 Image is ready for all clipboard operations.`,
          provider: provider,
        };
      }
    }

    // Fallback analysis
    return {
      content: `🖼️ Basic Image Analysis:\n\nImage detected and processed successfully.\n\n📊 Technical details:\n- Format: ${getImageFormatFromDataUrl(imageDataUrl)}\n- Data size: ${Math.round(imageDataUrl.length / 1024)}KB\n- Status: Ready for use\n\n💡 For advanced vision analysis:\n• Set Free Image API to "ollama-vision" (FREE local AI)\n• Or configure OpenAI in Paid Image API\n\n📋 Image is ready for clipboard operations.`,
      provider: "fallback",
    };
  } catch (error) {
    console.error("Image AI processing error:", error);
    return {
      content: `❌ Image analysis failed: ${error.message}\n\nPlease try again or configure AI vision API settings for advanced analysis.`,
      provider: "fallback",
    };
  }
}

function getImageTypeFromDataUrl(dataUrl) {
  if (dataUrl.includes("data:image/jpeg")) return "JPEG photo";
  if (dataUrl.includes("data:image/png")) return "PNG image";
  if (dataUrl.includes("data:image/gif")) return "GIF animation";
  if (dataUrl.includes("data:image/webp")) return "WebP image";
  if (dataUrl.includes("data:image/svg")) return "SVG vector";
  return "image file";
}

function getImageFormatFromDataUrl(dataUrl) {
  if (dataUrl.includes("data:image/jpeg")) return "JPEG";
  if (dataUrl.includes("data:image/png")) return "PNG";
  if (dataUrl.includes("data:image/gif")) return "GIF";
  if (dataUrl.includes("data:image/webp")) return "WebP";
  if (dataUrl.includes("data:image/svg")) return "SVG";
  return "Unknown";
}

async function processTextWithAI(text) {
  try {
    // Check if API settings are available
    const apiSettings = loadApiSettings();

    if (apiSettings) {
      // Get text provider and API settings
      const textProvider = getProviderFromSettings(apiSettings, "text");
      const { provider, apiKey } = getApiCredentials(
        apiSettings,
        "text",
        textProvider,
      );

      if (provider && apiKey) {
        // Try to use configured API for text improvement
        const prompt = `Please analyze and improve the following text while keeping its original meaning and tone:\n\n${text}`;

        if (provider === "openai") {
          const response = await fetch(
            "https://api.openai.com/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify({
                model: "gpt-4.1",
                messages: [
                  {
                    role: "system",
                    content:
                      "You are a helpful writing assistant. Analyze and improve text while maintaining its original meaning and tone.",
                  },
                  { role: "user", content: prompt },
                ],
                max_tokens: 500,
                temperature: 0.7,
              }),
            },
          );

          if (response.ok) {
            const data = await response.json();
            return {
              content: data.choices[0].message.content,
              provider: "openai",
            };
          }
        }
      }
    }

    // Enhanced fallback analysis without API
    const analysis = analyzeTextLocally(text);
    return {
      content: analysis,
      provider: "enhanced",
    };
  } catch (error) {
    console.error("AI processing error:", error);
    // Don't throw error to avoid blocking, return enhanced version
    const analysis = analyzeTextLocally(text);
    return {
      content: analysis,
      provider: "fallback",
    };
  }
}

function analyzeTextLocally(text) {
  const wordCount = text.trim().split(/\s+/).length;
  const charCount = text.length;
  const sentenceCount = text
    .split(/[.!?]+/)
    .filter((s) => s.trim().length > 0).length;
  const avgWordsPerSentence =
    sentenceCount > 0 ? Math.round(wordCount / sentenceCount) : 0;

  // Basic readability assessment
  let readabilityLevel = "Simple";
  if (avgWordsPerSentence > 20) readabilityLevel = "Complex";
  else if (avgWordsPerSentence > 15) readabilityLevel = "Moderate";

  // Content type detection
  let contentType = "General text";
  if (text.match(/^[A-Z][^.!?]*[.!?](\s+[A-Z][^.!?]*[.!?])*$/))
    contentType = "Formal writing";
  if (text.includes("@") && text.includes(".com"))
    contentType = "Email or contact info";
  if (text.match(/\d+/)) contentType = "Text with numbers/data";
  if (text.match(/^https?:\/\//)) contentType = "URL or link";

  // Generate suggestions
  const suggestions = [];
  if (avgWordsPerSentence > 25)
    suggestions.push("Consider breaking long sentences into shorter ones");
  if (text.includes("  ")) suggestions.push("Remove extra spaces");
  if (!text.match(/[.!?]$/))
    suggestions.push("Consider adding proper punctuation at the end");
  if (text === text.toUpperCase())
    suggestions.push(
      "Consider using proper capitalization instead of all caps",
    );
  if (text === text.toLowerCase() && text.length > 10)
    suggestions.push("Consider proper capitalization for better readability");

  return `📝 **Text Analysis Report**

📊 **Statistics:**
• Words: ${wordCount}
• Characters: ${charCount}
• Sentences: ${sentenceCount}
• Avg. words per sentence: ${avgWordsPerSentence}
• Reading level: ${readabilityLevel}
• Content type: ${contentType}

${
  suggestions.length > 0
    ? `💡 **Suggestions:**
${suggestions.map((s) => `• ${s}`).join("\n")}

`
    : ""
}✨ **Enhanced Version:**
${enhanceTextFormatting(text)}

💡 *For advanced AI analysis, grammar checking, and style improvements, configure an AI API in settings.*`;
}

function enhanceTextFormatting(text) {
  let enhanced = text
    .replace(/\s+/g, " ") // Remove extra spaces
    .replace(/([.!?])\s*([a-z])/g, "$1 $2") // Ensure space after punctuation
    .trim();

  // Capitalize first letter if it's not already
  if (enhanced.length > 0 && enhanced[0] !== enhanced[0].toUpperCase()) {
    enhanced = enhanced[0].toUpperCase() + enhanced.slice(1);
  }

  return enhanced;
}

// ==========================================
// DIRECTORY SCANNING
// ==========================================

async function scanDirectoriesForFiles() {
  try {
    await scanTextDirectory();
    await scanEmojiDirectory();
    await scanAssetsDirectory();
  } catch (error) {
    console.warn("Directory scanning completed with some errors:", error);
  }
}

async function scanTextDirectory() {
  const textExtensions = ["txt", "md", "text"];
  const knownTextFiles = ["sample.txt", "texts.txt"]; // Known files in clipboard/assets/txt/

  const configuredPath = getStoredPath("text");
  const detectedFiles = [];

  // Check for known text files if we're using the default path
  if (configuredPath === "clipboard/assets/txt/" || configuredPath === "txt/") {
    for (const filename of knownTextFiles) {
      const fullPath = configuredPath + filename;
      const ext = filename.split(".").pop().toLowerCase();

      if (textExtensions.includes(ext)) {
        if (await checkFileExists(fullPath)) {
          detectedFiles.push({
            name: filename,
            path: fullPath,
            extension: ext,
          });
        }
      }
    }
  } else {
    // For custom paths, use the standard scanning
    const commonNames = [
      "snippet",
      "template",
      "note",
      "text",
      "content",
      "readme",
      "info",
      "texts",
    ];
    const scanResult = await scanDirectoryForFiles(
      configuredPath,
      textExtensions,
      commonNames,
    );
    detectedFiles.push(...scanResult);
  }

  if (detectedFiles.length > 0) {
    await loadDetectedTextFiles(detectedFiles);
  }
}

async function loadDetectedTextFiles(detectedFiles) {
  const snippets = getStoredSnippets().map((snippet) => ({ ...snippet }));
  let added = 0;

  for (const file of detectedFiles) {
    try {
      const response = await fetch(file.path);
      if (!response.ok) continue;
      const content = (await response.text()).trim();
      if (!content) continue;

      const alreadyStored = snippets.some(
        (snippet) =>
          snippet.sourcePath === file.path || snippet.content === content,
      );
      if (alreadyStored) continue;

      snippets.push({
        id: `file-snippet-${Date.now()}-${added}`,
        content,
        folder: "general",
        name: file.name,
        sourcePath: file.path,
      });
      added++;
    } catch (error) {
      console.warn(`Failed to load text file ${file.path}:`, error);
    }
  }

  if (added > 0) {
    try {
      saveSnippets(snippets);
      renderSnippets(snippets);
      console.log(`Added ${added} text file${added === 1 ? "" : "s"} to Library`);
    } catch (error) {
      console.error("Failed to persist detected text files:", error);
      showToast(
        "Detected text files could not be saved because Library storage is full.",
        "warning",
      );
    }
  }
}

async function scanEmojiDirectory() {
  const emojiExtensions = ["txt", "json", "csv"];
  const knownEmojiFiles = ["emojis.txt", "sample.csv", "emoji-database.json"]; // Known files in clipboard/assets/emoji/

  const configuredPath = getStoredPath("emoji");
  const detectedFiles = [];

  // Check for known emoji files if we're using the default path
  if (configuredPath === "clipboard/assets/emoji/" || configuredPath === "assets/emoji/" || configuredPath === "emoji/") {
    for (const filename of knownEmojiFiles) {
      const fullPath = configuredPath + filename;
      const ext = filename.split(".").pop().toLowerCase();

      if (emojiExtensions.includes(ext)) {
        if (await checkFileExists(fullPath)) {
          detectedFiles.push({
            name: filename,
            path: fullPath,
            extension: ext,
          });
        }
      }
    }
  } else {
    // For custom paths, use the standard scanning
    const commonNames = ["emoji", "emoticon", "symbols", "unicode", "emojis"];
    const scanResult = await scanDirectoryForFiles(
      configuredPath,
      emojiExtensions,
      commonNames,
    );
    detectedFiles.push(...scanResult);
  }

  if (detectedFiles.length > 0) {
    await loadDetectedEmojiFiles(detectedFiles);
  }
}

async function scanAssetsDirectory() {
  const imageExtensions = ["png", "jpg", "jpeg", "gif", "webp", "svg"];
  const commonNames = [
    "icon",
    "image",
    "logo",
    "avatar",
    "picture",
    "photo",
    "graphic",
  ];

  const configuredPath = getStoredPath("icon"); // Use configured path instead of hardcoded

  // Add known files from the actual clipboard/assets/images directory
  const knownAssets = [
    "BenDes-AI-tr@1024x1024.png",
    "BenDes_Invincible@512x512.png",
    "cloudinary.png",
    "cloudinary.webp",
    "cloudinaryAPIlogo256px.svg",
    "cloudinaryAPIlogo256px.webp",
    "cloudinaryAPIlogo32px.png",
    "cloudinaryAPIlogo32px.svg",
    "cloudinaryAPIlogo32px.webp",
  ];

  const detectedFiles = [];

  // Check for known assets if we're using the default assets path
  if (configuredPath === "clipboard/assets/images/" || configuredPath === "assets/images/" || configuredPath === "assets/") {
    for (const filename of knownAssets) {
      const fullPath = configuredPath + filename;
      const ext = filename.split(".").pop().toLowerCase();

      if (imageExtensions.includes(ext)) {
        if (await checkFileExists(fullPath)) {
          detectedFiles.push({
            name: filename,
            path: fullPath,
            extension: ext,
          });
        }
      }
    }
  } else {
    // For custom paths, use the standard scanning
    const scanResult = await scanDirectoryForFiles(
      configuredPath,
      imageExtensions,
      commonNames,
    );
    detectedFiles.push(...scanResult);
  }

  if (detectedFiles.length > 0) {
    await loadDetectedImageFiles(detectedFiles);
    console.log(`Found ${detectedFiles.length} images in ${configuredPath}`);
  }
}

async function loadDetectedImageFiles(detectedFiles) {
  const icons = getStoredIcons().map((icon) => ({ ...icon }));
  let added = 0;

  detectedFiles.forEach((file) => {
    const exists = icons.some(
      (icon) => icon.dataUrl === file.path || icon.sourcePath === file.path,
    );
    if (exists) return;

    icons.push({
      id: `detected-image-${Date.now()}-${added}`,
      name: file.name,
      dataUrl: file.path,
      sourcePath: file.path,
      mediaType: "image",
      isReference: true,
      fromLibrary: true,
      timestamp: Date.now(),
    });
    added++;
  });

  if (added > 0) {
    try {
      saveIcons(icons);
      loadStoredIcons();
      console.log(`Added ${added} detected image${added === 1 ? "" : "s"} to Library`);
    } catch (error) {
      console.error("Failed to persist detected images:", error);
      showToast(
        "Detected images could not be saved because Library storage is full.",
        "warning",
      );
    }
  }
}

async function scanDirectoryForFiles(directory, extensions, commonNames) {
  const detectedFiles = [];

  try {
    const response = await fetch(directory);
    if (response.ok) {
      const html = await response.text();
      const files = parseDirectoryListing(html, extensions);
      for (const file of files) {
        const fullPath = directory + file;
        if (await checkFileExists(fullPath)) {
          detectedFiles.push({
            name: file,
            path: fullPath,
            extension: file.split(".").pop().toLowerCase(),
          });
        }
      }
    }
  } catch (error) {
    console.log(
      `Directory listing not available for ${directory}, trying common filenames`,
    );
  }

  for (const name of commonNames) {
    for (const ext of extensions) {
      const filename = `${name}.${ext}`;
      const fullPath = directory + filename;

      if (await checkFileExists(fullPath)) {
        if (!detectedFiles.find((f) => f.path === fullPath)) {
          detectedFiles.push({
            name: filename,
            path: fullPath,
            extension: ext,
          });
        }
      }
    }
  }

  // Disabled generic file scanning to reduce 404 errors
  // Only check for actual files if you know they exist
  /*
    for (let i = 1; i <= 10; i++) {
        for (const ext of extensions) {
            const filename = `file${i}.${ext}`;
            const fullPath = directory + filename;
            
            if (await checkFileExists(fullPath)) {
                if (!detectedFiles.find(f => f.path === fullPath)) {
                    detectedFiles.push({
                        name: filename,
                        path: fullPath,
                        extension: ext
                    });
                }
            }
        }
    }
    */

  console.log(
    `Detected ${detectedFiles.length} files in ${directory}:`,
    detectedFiles.map((f) => f.name),
  );
  return detectedFiles;
}

function parseDirectoryListing(html, extensions) {
  const files = [];
  const regex = /<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/gi;
  let match;

  while ((match = regex.exec(html)) !== null) {
    const filename = match[1];
    const ext = filename.split(".").pop().toLowerCase();

    if (extensions.includes(ext) && !filename.includes("/")) {
      files.push(filename);
    }
  }

  return files;
}

async function checkFileExists(url) {
  try {
    const response = await fetch(url, { method: "HEAD" });
    return response.ok;
  } catch (error) {
    return false;
  }
}

// ==========================================
// CORE CLIPBOARD FUNCTIONS
// ==========================================

const CLIP_STORAGE_KEY = "smartClips";
const CLIP_TYPES = new Set(["text", "image", "audio", "video"]);

function createClipId(type = "clip") {
  return (
    globalThis.crypto?.randomUUID?.() ||
    type + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8)
  );
}

function inferClipType(content, declaredType = "") {
  const type = String(declaredType || "").toLowerCase();
  if (CLIP_TYPES.has(type)) return type;
  const value = String(content || "").toLowerCase();
  if (
    value.startsWith("data:image/") ||
    /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/.test(value)
  ) return "image";
  if (
    value.startsWith("data:audio/") ||
    /\.(mp3|wav|ogg|m4a|aac|flac)(\?|#|$)/.test(value)
  ) return "audio";
  if (
    value.startsWith("data:video/") ||
    /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/.test(value)
  ) return "video";
  return "text";
}

function normalizeClip(rawClip) {
  if (typeof rawClip === "string") {
    return {
      id: createClipId("text"),
      type: "text",
      content: rawClip,
      timestamp: new Date().toISOString(),
    };
  }
  if (!rawClip || typeof rawClip !== "object") return null;

  const {
    dataUrl: legacyDataUrl,
    url: legacyUrl,
    text: legacyText,
    ...currentFields
  } = rawClip;
  const content =
    rawClip.content ?? legacyDataUrl ?? legacyUrl ?? legacyText ?? "";
  if (typeof content !== "string" || !content.trim()) return null;

  const type = inferClipType(content, rawClip.type);
  const timestampValue = rawClip.timestamp || rawClip.createdAt || Date.now();
  const parsedTimestamp = Number.isFinite(Number(timestampValue))
    ? new Date(Number(timestampValue))
    : new Date(timestampValue);

  return {
    ...currentFields,
    id: String(rawClip.id || createClipId(type)),
    type,
    content,
    timestamp: Number.isNaN(parsedTimestamp.getTime())
      ? new Date().toISOString()
      : parsedTimestamp.toISOString(),
    ...(type === "image" && {
      imageType:
        rawClip.imageType ||
        rawClip.mimeType ||
        content.match(/^data:(image\/[^;]+)/)?.[1] ||
        "image/png",
    }),
    ...(rawClip.name && { name: String(rawClip.name) }),
  };
}

function loadClips() {
  try {
    const savedClips = localStorage.getItem(CLIP_STORAGE_KEY);
    const parsed = savedClips ? JSON.parse(savedClips) : [];
    const source = Array.isArray(parsed) ? parsed : [];
    clips = source.map(normalizeClip).filter(Boolean);

    const migrated = JSON.stringify(clips);
    if (savedClips && migrated !== savedClips) {
      try {
        localStorage.setItem(CLIP_STORAGE_KEY, migrated);
      } catch (migrationError) {
        console.warn(
          "Clips loaded, but legacy storage migration could not be persisted:",
          migrationError,
        );
        showToast(
          "Clips loaded, but storage is too full to finish media migration.",
          "warning",
        );
      }
    }
  } catch (error) {
    console.error("Failed to load clips from localStorage:", error);
    clips = [];
    showToast(
      "Clips could not be loaded. The saved data may be damaged.",
      "error",
    );
  }
  // Browser form restoration can revive a stale search after reload. Clips
  // should always start visible; searches remain session-only.
  if (searchInput) searchInput.value = "";
  clearSearchBtn?.classList.remove("visible");
  renderClips();
}

function saveClips() {
  try {
    localStorage.setItem(CLIP_STORAGE_KEY, JSON.stringify(clips));
    updateClipsCount();
    return true;
  } catch (error) {
    console.error("Failed to save clips to localStorage:", error);
    const quotaMessage =
      error?.name === "QuotaExceededError"
        ? "Clip storage is full. Remove large media or export your clips first."
        : "Clip could not be saved.";
    showToast(quotaMessage, "error");
    updateClipsCount();
    return false;
  }
}

function addClip(rawClip, { announce = true } = {}) {
  const clip = normalizeClip({
    ...rawClip,
    id: rawClip?.id || createClipId(rawClip?.type),
    timestamp: rawClip?.timestamp || new Date().toISOString(),
  });
  if (!clip) {
    showToast("Nothing to add to Clips.", "warning");
    return null;
  }
  clips.unshift(clip);
  if (!saveClips()) {
    clips = clips.filter((candidate) => candidate.id !== clip.id);
    updateClipsCount();
    return null;
  }
  const clearedSearch = Boolean(searchInput?.value.trim());
  if (searchInput) searchInput.value = "";
  clearSearchBtn?.classList.remove("visible");
  renderClips();
  if (announce) {
    showToast(
      clearedSearch ? "Added to Clips. Previous search cleared." : "Added to Clips.",
      "success",
    );
  }
  return clip;
}

window.addClip = addClip;

function addToClipboard() {
  let clip;
  if (textInputContainer?.classList.contains("active")) {
    const content = clipboardInput.value.trim();
    if (!content) return;
    clip = addClip({ type: "text", content });
    if (clip) clipboardInput.value = "";
  } else if (imageInputContainer?.classList.contains("active")) {
    if (!window.currentImageData) return;
    clip = addClip({
      type: "image",
      content: window.currentImageData,
      imageType: window.currentImageType || "image/png",
    });
    if (clip) clearImagePreview();
  }
}

function renderClips() {
  if (!clipsList) return;
  clipsList.innerHTML = "";

  if (clips.length === 0) {
    clipsList.innerHTML = `
            <div class="empty-state">
                <p>No clips yet. Add something!</p>
            </div>
        `;
    updateClipsCount();
    return;
  }

  const fragment = document.createDocumentFragment();
  clips.forEach((clip) => {
    const clipElement = createClipElement(clip);
    if (clipElement) {
      fragment.appendChild(clipElement);
    }
  });
  clipsList.appendChild(fragment);
  updateClipsCount();
}

/* ────────────────────────────────────────────────────────────────────
   Iceoff-openable clip format detection & launcher.
   When a clip's text payload looks like HTML, a SmartProj JSON, or
   Markdown, we show an extra "Open in Iceoff" flake button and a
   filename badge in the clip row. The launcher reuses the same
   pendingInsert protocol used by the text-snippets "Clipboard" tab.
──────────────────────────────────────────────────────────────────── */

// Minimum content length before we bother inspecting — avoids
// flagging a 3-char "<p>" paste as a full document.
const ICEOFF_CLIP_MIN_LENGTH = 40;

function detectIceoffFormat(content) {
  if (typeof content !== "string") return null;
  const trimmed = content.trim();
  if (trimmed.length < ICEOFF_CLIP_MIN_LENGTH) return null;
  // SmartProj JSON — iceoff's own native project wrapper.
  if (trimmed.startsWith("{") && /"smartproj"\s*:/i.test(trimmed)) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && parsed.smartproj) return "smartproj";
    } catch (_) {
      /* malformed, fall through */
    }
  }
  // Full HTML document.
  if (/^\s*<!doctype\s+html/i.test(trimmed)) return "html";
  // HTML fragment — needs at least one paired or self-closing tag
  // beyond a bare chevron, otherwise any angle-bracketed word matches.
  if (
    /<\/?(?:html|body|div|p|h[1-6]|section|article|table|ul|ol|span|a|img|br|hr)\b[^>]*>/i.test(
      trimmed,
    )
  ) {
    return "html";
  }
  // Markdown — rough heuristic: heading, fenced code, or list marker
  // appearing at the start of a line.
  if (/^(#{1,6}\s|[-*+]\s|\d+\.\s|```)/m.test(trimmed)) return "md";
  return null;
}

// Pretty filename + accent color used in the clip header + flake.
const ICEOFF_FMT_META = {
  html: { ext: "html", accent: "#f97316", label: "HTML fragment" },
  smartproj: { ext: "smartproj", accent: "#7dd3fc", label: "SmartProj" },
  md: { ext: "md", accent: "#a855f7", label: "Markdown" },
};

function iceoffClipFileName(clip, fmt) {
  // Derive a readable filename: take the first non-empty line of
  // content (stripped of tags), truncate, slugify, append extension.
  const meta = ICEOFF_FMT_META[fmt] || { ext: "txt" };
  const firstLine =
    (clip.content || "")
      .replace(/<[^>]+>/g, " ")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s.length > 0) || "clip";
  const slug =
    firstLine
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "clip";
  return `${slug}.${meta.ext}`;
}

function renderIceoffClipHeader(clip, fmt) {
  const meta = ICEOFF_FMT_META[fmt] || { accent: "#7dd3fc", label: fmt };
  const name = iceoffClipFileName(clip, fmt);
  const ext = (name.split(".").pop() || "").toLowerCase();
  return `
    <div class="iceoff-clip-header" style="display:flex;align-items:center;gap:6px;margin-bottom:4px;font-size:10px;color:${meta.accent};">
      ${iceoffFileTypeSvg(ext, meta.accent, 13)}
      <span class="iceoff-clip-badge" style="font-weight:600;letter-spacing:.02em;">${escapeHtml(name)}</span>
      <span style="opacity:.7;">· ${meta.label}</span>
    </div>`;
}

function renderIceoffClipButton(clipId) {
  // Transparent "open in iceoff" button — same Δ-style flake used
  // elsewhere. Per-clip gradient id so SMIL stops stay independent.
  const gid = `iceoffClipGrad-${clipId}`;
  return `
    <button class="clip-btn open-in-iceoff-btn" data-app="iceoff" data-id="${clipId}" title="Open in Smart IceOff"
      style="background:transparent;border:1px solid rgba(125,211,252,.5);padding:2px 8px;display:inline-flex;align-items:center;gap:4px;">
      <svg class="iceoff-clip-flake" viewBox="0 0 64 64" width="14" height="14" aria-hidden="true">
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#06b6d4"/>
            <stop offset="50%" stop-color="#ffffff"/>
            <stop offset="100%" stop-color="#60a5fa"/>
            <animate attributeName="x1" values="-100%;0%;-100%" dur="5s" repeatCount="indefinite"/>
            <animate attributeName="x2" values="0%;100%;0%" dur="5s" repeatCount="indefinite"/>
          </linearGradient>
        </defs>
        <g class="ice-flake">
          <g class="ice-spark" stroke="url(#${gid})">
            <line x1="32" y1="12" x2="32" y2="22"/>
            <line x1="32" y1="42" x2="32" y2="52"/>
            <line x1="12" y1="32" x2="22" y2="32"/>
            <line x1="42" y1="32" x2="52" y2="32"/>
            <line x1="18" y1="18" x2="25" y2="25"/>
            <line x1="39" y1="39" x2="46" y2="46"/>
            <line x1="46" y1="18" x2="39" y2="25"/>
            <line x1="25" y1="39" x2="18" y2="46"/>
          </g>
        </g>
        <circle class="ice-core" cx="32" cy="32" r="5.5" fill="url(#${gid})"/>
      </svg>
      <span>IceOff</span>
    </button>`;
}

function openClipInIceoff(clipId) {
  const clip = clips.find((c) => c.id === clipId);
  if (!clip || clip.type !== "text") return;
  const fmt = detectIceoffFormat(clip.content);
  if (!fmt) return;
  const fileName = iceoffClipFileName(clip, fmt);
  // For SmartProj content iceoff treats payload.html as the full
  // project JSON; for html/md we hand the raw body through and let
  // iceoff's clipboard-tab renderer escape/show it.
  const payload = {
    source: "clipboard-manager",
    clipId: clip.id,
    snippetId: `clip-${clip.id}`,
    mode: fmt === "smartproj" ? "smartproj" : "clipboard-tab",
    tabTitle: fileName,
    fileName,
    format: fmt,
    html:
      fmt === "html"
        ? clip.content
        : escapeHtml(clip.content).replace(/\n/g, "<br>"),
    text: clip.content || "",
    ts: Date.now(),
  };
  try {
    localStorage.setItem("smart-iceoff:pendingInsert", JSON.stringify(payload));
  } catch (err) {
    console.warn("Failed to stage iceoff payload", err);
  }
  openClipboardApp("iceoff");
}

function createClipElement(clip) {
  const clipElement = document.createElement("li");
  clipElement.className = "clip-item";
  clipElement.dataset.id = clip.id;
  const handle = `
        <div class="handle" title="Drag to reorder">
            <svg viewBox="0 0 24 24" width="16" height="16">
                <path fill="currentColor" d="M3,15H21V13H3V15M3,19H21V17H3V19M3,11H21V9H3V11M3,5H21V7H3V5Z" />
            </svg>
        </div>`;
  let contentHTML = "";
  let actionsHTML = "";
  if (clip.type === "text") {
    const fmt = detectIceoffFormat(clip.content);
    contentHTML = `
            <div class="clip-content">
                ${fmt ? renderIceoffClipHeader(clip, fmt) : ""}
                <div class="clip-text">${escapeHtml(clip.content)}</div>
            </div>`;
    actionsHTML = `
            <div class="clip-actions">
                ${fmt ? renderIceoffClipButton(clip.id) : ""}
                <button class="clip-btn copy-btn" title="Copy Text">Copy</button>
                <button class="clip-btn delete-btn" title="Delete Clip">Delete</button>
            </div>`;
    if (fmt) clipElement.dataset.iceoffFormat = fmt;
  } else if (clip.type === "image") {
    contentHTML = `
            <div class="clip-content clip-image-container">
                <img class="clip-image" src="${escapeHtml(clip.content)}" alt="${escapeHtml(clip.name || "Clipped image")}" loading="lazy">
                <button class="expand-image" title="Expand Image">Expand</button>
            </div>`;
    actionsHTML = `
            <div class="clip-actions">
                <button class="clip-btn copy-btn" title="Copy Image">Copy</button>
                <button class="clip-btn download-btn" title="Save Image">Save</button>
                <button class="clip-btn delete-btn" title="Delete Clip">Delete</button>
            </div>`;
  } else if (clip.type === "audio" || clip.type === "video") {
    const mediaName = escapeHtml(
      clip.name || (clip.type === "audio" ? "Audio clip" : "Video clip"),
    );
    const mediaSource = escapeHtml(clip.content);
    contentHTML = `
            <div class="clip-content clip-media-container">
                <div class="clip-media-name">${mediaName}</div>
                <${clip.type} class="clip-media" src="${mediaSource}" controls preload="metadata"></${clip.type}>
            </div>`;
    actionsHTML = `
            <div class="clip-actions">
                <button class="clip-btn copy-btn" title="Copy media URL">Copy URL</button>
                <button class="clip-btn download-btn" title="Save ${clip.type}">Save</button>
                <button class="clip-btn delete-btn" title="Delete Clip">Delete</button>
            </div>`;
  } else {
    return null;
  }
  clipElement.innerHTML = handle + contentHTML + actionsHTML;
  return clipElement;
}

async function copyClip(id) {
  const clip = clips.find((candidate) => candidate.id === id);
  if (!clip) return;
  try {
    if (clip.type === "text") {
      await navigator.clipboard.writeText(clip.content);
    } else if (clip.type === "image") {
      const response = await fetch(clip.content);
      const blob = await response.blob();
      const imageType = clip.imageType || blob.type || "image/png";
      const item = new ClipboardItem({ [imageType]: blob });
      await navigator.clipboard.write([item]);
    } else if (clip.type === "audio" || clip.type === "video") {
      if (clip.content.startsWith("data:")) {
        showToast("Embedded media is too large to copy. Use Save instead.", "info");
        return;
      }
      await navigator.clipboard.writeText(clip.content);
    }
    showCopySuccess(id);
  } catch (error) {
    console.error("Failed to copy:", error);
    showToast("Copy failed or clipboard permission was denied.", "error");
  }
}

function showCopySuccess(id) {
  const clipElement = clipsList?.querySelector(`.clip-item[data-id="${id}"]`);
  if (clipElement) {
    clipElement.classList.add("flash-success");
    setTimeout(() => {
      clipElement?.classList.remove("flash-success");
    }, copySuccessFlashDuration);
  }
}

function deleteClip(id) {
  clips = clips.filter((clip) => clip.id !== id);
  saveClips();

  const clipElement = clipsList?.querySelector(`.clip-item[data-id="${id}"]`);
  clipElement?.remove();

  if (clips.length === 0) {
    renderClips();
  } else {
    updateClipsCount();
  }

  if (searchInput?.value) {
    filterClips();
  }
}

function downloadClipMedia(id) {
  const clip = clips.find((candidate) => candidate.id === id);
  if (!clip || !["image", "audio", "video"].includes(clip.type)) return;
  const mime =
    clip.imageType ||
    clip.mimeType ||
    clip.content.match(/^data:([^;,]+)/)?.[1] ||
    "";
  const extensionByType = { image: "png", audio: "webm", video: "mp4" };
  const extension = (mime.split("/")[1] || extensionByType[clip.type])
    .replace("jpeg", "jpg").split("+")[0];
  const safeName = String(clip.name || `clip_${id}.${extension}`).replace(
    /[\\/:*?"<>|]+/g, "-",
  );
  const link = document.createElement("a");
  link.href = clip.content;
  link.download = safeName.includes(".") ? safeName : `${safeName}.${extension}`;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function filterClips() {
  if (!searchInput || !clipsList) return;
  const searchTerm = searchInput.value.trim().toLowerCase();
  const hasSearchTerm = searchTerm.length > 0;
  clearSearchBtn?.classList.toggle("visible", hasSearchTerm);
  let visibleCount = 0;
  const items = clipsList.querySelectorAll(".clip-item");
  let emptyState = clipsList.querySelector(".empty-state");
  items.forEach((item) => {
    const clip = clips.find((candidate) => candidate.id === item.dataset.id);
    const searchableContent = clip?.content?.startsWith("data:") ? "" : clip?.content || "";
    const haystack = [clip?.name || "", clip?.type || "", searchableContent]
      .join(" ").toLowerCase();
    const isVisible = Boolean(clip) && (!hasSearchTerm || haystack.includes(searchTerm));
    item.style.display = isVisible ? "" : "none";
    if (isVisible) visibleCount++;
  });
  if (hasSearchTerm && visibleCount === 0 && clips.length > 0) {
    if (!emptyState) {
      emptyState = document.createElement("div");
      emptyState.className = "empty-state";
      clipsList.appendChild(emptyState);
    }
    emptyState.innerHTML =
      '<p>No clips match your search.</p><button type="button" class="clear-clip-search-empty">Clear search and show all clips</button>';
    emptyState.style.display = "";
  } else if (emptyState) {
    emptyState.style.display = clips.length === 0 ? "" : "none";
  }
}

function clearSearch() {
  if (searchInput) searchInput.value = "";
  clearSearchBtn?.classList.remove("visible");
  filterClips();
}

function updateClipsCount() {
  if (clipsCount) {
    clipsCount.textContent = clips.length;
  }
}

function clearAllClips() {
  if (
    confirm(
      "Are you sure you want to clear ALL saved clips? This cannot be undone.",
    )
  ) {
    clips = [];
    saveClips();
    renderClips();
  }
}

// ==========================================
// INPUT HANDLING
// ==========================================

function toggleInputType(type) {
  const isText = type === "text";
  textTypeBtn?.classList.toggle("active", isText);
  imageTypeBtn?.classList.toggle("active", !isText);
  textInputContainer?.classList.toggle("active", isText);
  imageInputContainer?.classList.toggle("active", !isText);

  const instructions = document.getElementById("pasteInstructions");
  if (instructions) {
    instructions.textContent = isText
      ? "Paste or type text..."
      : "Paste, drop or upload image...";
  }

  if (isText && clipboardInput) {
    clipboardInput.focus();
  }
}

function handleDragOver(e) {
  e.preventDefault();
  imageDropzone?.classList.add("dragover");
}

function handleDragLeave() {
  imageDropzone?.classList.remove("dragover");
}

function handleDrop(e) {
  e.preventDefault();
  imageDropzone?.classList.remove("dragover");
  if (e.dataTransfer.files.length > 0) {
    const file = e.dataTransfer.files[0];
    if (file.type.startsWith("image/")) {
      handleImageFile(file);
    } else {
      alert("Please drop an image file.");
    }
  }
}

function handlePaste(e) {
  if (
    imageInputContainer?.classList.contains("active") &&
    !["TEXTAREA", "INPUT"].includes(document.activeElement?.tagName)
  ) {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.includes("image")) {
        const blob = items[i].getAsFile();
        if (blob) {
          handleImageFile(blob);
          e.preventDefault();
          break;
        }
      }
    }
  }
}

function handleImageSelect(e) {
  if (e.target?.files?.length > 0) {
    handleImageFile(e.target.files[0]);
    e.target.value = "";
  }
}

function handleImageFile(file) {
  if (!file || !file.type.startsWith("image/")) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    window.currentImageData = e.target?.result;
    window.currentImageType = file.type;
    if (previewImg && imagePreview && imageDropzone) {
      previewImg.src = window.currentImageData;
      imagePreview.classList.remove("hidden");
      imageDropzone.style.display = "none";
    }
  };
  reader.onerror = (e) => {
    console.error("FileReader error:", e);
    alert("Error reading file.");
  };
  reader.readAsDataURL(file);
}

function clearImagePreview() {
  window.currentImageData = null;
  window.currentImageType = null;
  if (previewImg) previewImg.src = "";
  imagePreview?.classList.add("hidden");
  if (imageDropzone) imageDropzone.style.display = "";
  if (imageInput) imageInput.value = "";
}

// ==========================================
// UI MANAGEMENT
// ==========================================

function switchTab(tabName) {
  tabBtns?.forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
  });
  tabContents?.forEach((content) => {
    content.classList.toggle("active", content.id === `${tabName}Tab`);
  });
}

function toggleTheme() {
  const html = document.documentElement;
  const currentTheme = html.getAttribute("data-theme");
  const newTheme = currentTheme === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", newTheme);
  try {
    localStorage.setItem("theme", newTheme);
  } catch (e) {
    console.error("Failed to save theme to localStorage:", e);
  }
}

function loadTheme() {
  try {
    const savedTheme = localStorage.getItem("theme");
    const prefersDark = window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true;
    const themeToSet = savedTheme || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", themeToSet);
  } catch (e) {
    console.warn("Could not load theme preference:", e);
    document.documentElement.setAttribute("data-theme", "dark");
  }
}

function showExportModal() {
  updateExportStorageSummary();
  if (exportModal) exportModal.style.display = "block";
}

function hideExportModal() {
  if (exportModal) exportModal.style.display = "none";
}

function setupImageModalOverlay() {
  let overlay = document.getElementById("imageModalOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "imageModalOverlay";
    overlay.innerHTML = `<img id="imageModalContent" alt="Expanded Image">`;
    document.body.appendChild(overlay);

    overlay.addEventListener("click", () => {
      overlay.style.display = "none";
    });

    const content = overlay.querySelector("#imageModalContent");
    content?.addEventListener("click", (e) => e.stopPropagation());

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && overlay.style.display === "flex") {
        overlay.style.display = "none";
      }
    });
  }
}

function expandImage(src) {
  const overlay = document.getElementById("imageModalOverlay");
  const content = document.getElementById("imageModalContent");
  if (overlay && content && src) {
    content.src = src;
    overlay.style.display = "flex";
  }
}

function setupLinkModal() {
  const linkModal = document.getElementById("linkModal");
  const linkInput = document.getElementById("linkInput");
  const saveLinkBtn = document.getElementById("saveLinkBtn");
  const cancelLinkBtn = document.getElementById("cancelLinkBtn");
  const closeLinkModalBtn = linkModal?.querySelector(".link-close-modal");

  saveLinkBtn?.addEventListener("click", saveLinkFromModal);
  cancelLinkBtn?.addEventListener("click", hideLinkModal);
  closeLinkModalBtn?.addEventListener("click", hideLinkModal);

  linkModal?.addEventListener("click", (e) => {
    if (e.target === linkModal) {
      hideLinkModal();
    }
  });
}

function showLinkModal() {
  const linkModal = document.getElementById("linkModal");
  if (linkModal) {
    linkModal.style.display = "flex";
    const linkInput = document.getElementById("linkInput");
    if (linkInput) {
      linkInput.value = "";
      linkInput.focus();
    }
  }
}

function hideLinkModal() {
  const linkModal = document.getElementById("linkModal");
  const linkInput = document.getElementById("linkInput");
  if (linkModal) {
    linkModal.style.display = "none";
    if (linkInput) linkInput.value = "";
  }
}

async function saveLinkFromModal() {
  const linkInput = document.getElementById("linkInput");
  const url = linkInput?.value.trim();

  if (!url) {
    alert("Please enter a valid URL");
    return;
  }

  const mediaType = getMediaType(url);
  if (!mediaType) {
    alert(
      "Please enter a valid media URL (images: png, jpg, gif, webp, svg | videos: mp4, webm)",
    );
    return;
  }

  try {
    const storedLinks = JSON.parse(localStorage.getItem("icon-links") || "[]");
    if (!storedLinks.includes(url)) {
      storedLinks.push(url);
      localStorage.setItem("icon-links", JSON.stringify(storedLinks));
    }

    await addIconFromUrl(url);

    hideLinkModal();
    const typeEmoji = mediaType === "video" ? "🎬" : "🖼️";
    showCopySuccess(
      `${typeEmoji} ${mediaType.charAt(0).toUpperCase() + mediaType.slice(1)} added to library!`,
    );
  } catch (error) {
    console.error("Failed to add media link:", error);
    alert("Failed to add media. Please check the URL and try again.");
  }
}

// ==========================================
// EXPORT FUNCTIONALITY
// ==========================================

const CLIPBOARD_LIBRARY_STORAGE_KEYS = [
  "custom-text-snippets",
  "custom-snippet-folders",
  "custom-emojis",
  "custom-icon-images",
  "hasUserCustomizedIcons",
  "custom-icon-library",
  "icon-links",
  "iconLibrary",
  "savedPaths",
  "custom-3d-assets",
  "icon-custom-folders",
  "skeleton-icon-library",
  "skelCustomIcons",
  "svg-asset-library",
  "textSnippets",
  "enigma-master-hash",
  "enigma-remember-pwd",
  "enigma-vault-hash",
  "enigma-vault-secrets",
];

const CLIPBOARD_PREFERENCE_STORAGE_KEYS = [
  "collapsedAiLabSections",
  "collapsedLibrarySections",
  "collapsedTssSections",
  "smdeltartSmartSettings",
  "snippetViewMode",
  "sprite-mgr.thumbSize",
  LIBRARY_SAVE_STATE_KEY,
];

function getStorageUsageForKeys(keys) {
  return [...new Set(keys)].reduce((total, key) => {
    const value = localStorage.getItem(key);
    return value === null ? total : total + new Blob([key, value]).size;
  }, 0);
}

function removeLocalStorageKeys(keys) {
  [...new Set(keys)].forEach((key) => localStorage.removeItem(key));
}

function updateExportStorageSummary() {
  const summary = document.getElementById("exportStorageUsage");
  const clearClipsButton = document.getElementById("clearStoredClipsBtn");
  const appKeys = [
    CLIP_STORAGE_KEY,
    ...CLIPBOARD_LIBRARY_STORAGE_KEYS,
    ...CLIPBOARD_PREFERENCE_STORAGE_KEYS,
  ];
  if (summary) {
    summary.textContent =
      `Clipboard browser data: ${formatStorageBytes(getStorageUsageForKeys(appKeys))}. ` +
      "Linked files are not counted and are never deleted by these controls.";
  }
  if (clearClipsButton) {
    clearClipsButton.textContent = `Clear local Clips (${clips.length})`;
    clearClipsButton.disabled = clips.length === 0;
  }
}

async function clearLocalClipsFromExport() {
  const confirmed = await showConfirmDialog(
    `Remove all ${clips.length} Clips stored in this browser? Export first if you need a backup.`,
    { title: "Clear local Clips", confirmLabel: "Clear Clips" },
  );
  if (!confirmed) return;
  clips = [];
  localStorage.removeItem(CLIP_STORAGE_KEY);
  if (searchInput) searchInput.value = "";
  clearSearchBtn?.classList.remove("visible");
  renderClips();
  updateExportStorageSummary();
  await updateLibraryPersistencePanel();
  showToast("Local Clips cleared. Linked Library files were not deleted.", "success");
}

async function clearLocalLibraryFromExport() {
  const confirmed = await showConfirmDialog(
    "Remove locally stored Library items, folders, icons, emojis, and vault metadata from this browser? Linked Library files will not be deleted.",
    { title: "Clear local Library data", confirmLabel: "Clear Library data" },
  );
  if (!confirmed) return;
  removeLocalStorageKeys([
    ...CLIPBOARD_LIBRARY_STORAGE_KEYS,
    LIBRARY_SAVE_STATE_KEY,
  ]);
  hideExportModal();
  showToast("Local Library data cleared. Reloading defaults…", "success");
  setTimeout(() => window.location.reload(), 350);
}

async function resetClipboardBrowserDataFromExport() {
  const confirmed = await showConfirmDialog(
    "Reset all Clipboard Manager browser data, including Clips, Library items, UI preferences, and remembered file links? API Settings and linked files will not be deleted.",
    { title: "Reset Clipboard browser data", confirmLabel: "Reset Clipboard" },
  );
  if (!confirmed) return;
  removeLocalStorageKeys([
    CLIP_STORAGE_KEY,
    ...CLIPBOARD_LIBRARY_STORAGE_KEYS,
    ...CLIPBOARD_PREFERENCE_STORAGE_KEYS,
  ]);
  linkedAssetsJsonHandle = null;
  linkedLibraryRootHandle = null;
  await Promise.all([
    deleteStoredAssetsJsonHandle().catch(() => {}),
    deleteStoredLibraryRootHandle().catch(() => {}),
  ]);
  hideExportModal();
  showToast("Clipboard browser data reset. Reloading…", "success");
  setTimeout(() => window.location.reload(), 350);
}

function setupExportStorageUI() {
  document
    .getElementById("clearStoredClipsBtn")
    ?.addEventListener("click", () =>
      clearLocalClipsFromExport().catch(handleLibraryPersistenceError),
    );
  document
    .getElementById("clearStoredLibraryBtn")
    ?.addEventListener("click", () =>
      clearLocalLibraryFromExport().catch(handleLibraryPersistenceError),
    );
  document
    .getElementById("resetClipboardStorageBtn")
    ?.addEventListener("click", () =>
      resetClipboardBrowserDataFromExport().catch(handleLibraryPersistenceError),
    );
  updateExportStorageSummary();
}

function exportTextClips(format) {
  const textClips = clips.filter((clip) => clip.type === "text");
  if (textClips.length === 0) {
    alert("No text clips to export.");
    return;
  }

  let content, filename, type;
  if (format === "txt") {
    content = textClips.map((clip) => clip.content).join("\n\n---\n\n");
    filename = "clipboard_text_export.txt";
    type = "text/plain;charset=utf-8";
  } else if (format === "json") {
    content = JSON.stringify(textClips, null, 2);
    filename = "clipboard_text_export.json";
    type = "application/json;charset=utf-8";
  } else {
    return;
  }

  downloadBlob(new Blob([content], { type }), filename);
  hideExportModal();
}

function exportImagesIndividually() {
  const imageClips = clips.filter((clip) => clip.type === "image");
  if (imageClips.length === 0) {
    alert("No image clips to export.");
    return;
  }

  imageClips.forEach((clip, index) => {
    setTimeout(() => {
      const extension = clip.imageType ? clip.imageType.split("/")[1] : "png";
      const filename = `clipboard_image_${index + 1}.${extension}`;
      fetch(clip.content)
        .then((res) => res.blob())
        .then((blob) => downloadBlob(blob, filename))
        .catch((err) => {
          console.error("Failed to download image:", clip.id, err);
        });
    }, index * 150);
  });

  hideExportModal();
}

// ==========================================
// 🔐 ENCRYPTED EXPORT/IMPORT FUNCTIONS
// ==========================================

async function exportAllEncrypted() {
  const encryptToggle = document.getElementById("exportEncryptToggle");
  const passwordInput = document.getElementById("exportPassword");
  const confirmInput = document.getElementById("exportPasswordConfirm");

  // Collect all data
  const exportData = {
    version: "2.1",
    exportDate: new Date().toISOString(),
    clips: clips,
    iconLibrary: JSON.parse(localStorage.getItem("iconLibrary") || "[]"),
    savedPaths: JSON.parse(localStorage.getItem("savedPaths") || "[]"),
  };

  if (encryptToggle?.checked) {
    const password = passwordInput?.value;
    const confirm = confirmInput?.value;

    if (!password) {
      alert("Please enter a password for encryption.");
      return;
    }
    if (password !== confirm) {
      alert("Passwords do not match!");
      return;
    }
    if (password.length < 12) {
      alert("Use at least 12 characters for an encrypted backup password.");
      return;
    }

    try {
      // Encrypt the data
      const encrypted = await ClipboardEncryption.encrypt(exportData, password);
      const encryptedPackage = {
        type: "SmartClipboardEncrypted",
        ...encrypted,
      };

      const blob = new Blob([JSON.stringify(encryptedPackage, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      downloadBlob(blob, `clipboard_backup_encrypted_${Date.now()}.smc`);

      alert("✅ Encrypted backup saved! Keep your password safe.");
    } catch (e) {
      alert("❌ Encryption failed: " + e.message);
    }
  } else {
    // Unencrypted export
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    downloadBlob(blob, `clipboard_backup_${Date.now()}.json`);
  }

  hideExportModal();
}

async function importEncryptedBackup() {
  const fileInput = document.getElementById("importEncryptedFile");
  fileInput?.click();
}

async function handleImportEncryptedFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (
      ClipboardEncryption.isEncrypted(data) ||
      data.type === "SmartClipboardEncrypted"
    ) {
      // Encrypted file - ask for password
      const password = prompt("🔐 Enter password to decrypt backup:");
      if (!password) return;

      try {
        const decrypted = await ClipboardEncryption.decrypt(data, password);
        await restoreBackupData(decrypted);
        alert("✅ Encrypted backup restored successfully!");
      } catch (e) {
        alert("❌ Decryption failed: Wrong password or corrupted file.");
      }
    } else if (data.version && data.clips) {
      // Unencrypted backup
      await restoreBackupData(data);
      alert("✅ Backup restored successfully!");
    } else {
      alert("❌ Invalid backup file format.");
    }
  } catch (e) {
    alert("❌ Failed to read backup file: " + e.message);
  }

  // Reset file input
  event.target.value = "";
  hideExportModal();
}

async function restoreBackupData(data) {
  if (data.clips && Array.isArray(data.clips)) {
    // Ask if user wants to merge or replace
    const merge = confirm("Merge with existing clips? (Cancel = Replace all)");
    if (merge) {
      clips = [...clips, ...data.clips];
    } else {
      clips = data.clips;
    }
    saveClips();
    renderClips();
  }

  if (data.iconLibrary && Array.isArray(data.iconLibrary)) {
    localStorage.setItem("iconLibrary", JSON.stringify(data.iconLibrary));
  }

  if (data.savedPaths && Array.isArray(data.savedPaths)) {
    localStorage.setItem("savedPaths", JSON.stringify(data.savedPaths));
  }

  // Clipboard backups never restore API settings or credentials. Older
  // backups may still contain a settings field, which is deliberately ignored.
}

function setupExportEncryptionUI() {
  const encryptToggle = document.getElementById("exportEncryptToggle");
  const passwordSection = document.getElementById("exportPasswordSection");
  const exportAllBtn = document.getElementById("exportAllEncrypted");
  const importBtn = document.getElementById("importEncrypted");
  const importFile = document.getElementById("importEncryptedFile");

  const updateExportMode = () => {
    const encrypted = Boolean(encryptToggle?.checked);
    if (passwordSection) {
      passwordSection.style.display = encrypted ? "block" : "none";
    }
    if (exportAllBtn) {
      exportAllBtn.textContent = encrypted
        ? "🔐 Export Encrypted Backup"
        : "📦 Export Full Backup";
    }
  };

  encryptToggle?.addEventListener("change", updateExportMode);
  exportAllBtn?.addEventListener("click", exportAllEncrypted);
  importBtn?.addEventListener("click", importEncryptedBackup);
  importFile?.addEventListener("change", handleImportEncryptedFile);
  updateExportMode();
  setupExportStorageUI();
}

// ==========================================
// SORTABLE FUNCTIONALITY
// ==========================================

function initSortable() {
  if (!clipsList || typeof Sortable === "undefined") {
    console.warn("SortableJS not loaded or clipsList not found.");
    return;
  }

  new Sortable(clipsList, {
    animation: 150,
    handle: ".handle",
    ghostClass: "sortable-ghost",
    chosenClass: "sortable-chosen",
    dragClass: "sortable-drag",
    filter: ".empty-state",
    preventOnFilter: false,
    onEnd: function (evt) {
      const orderedIds = Array.from(evt.to.children)
        .map((item) => item.dataset?.id)
        .filter(Boolean);

      const newClipsOrder = orderedIds
        .map((id) => clips.find((c) => c.id === id))
        .filter(Boolean);

      if (
        newClipsOrder.length === clips.length &&
        JSON.stringify(newClipsOrder) !== JSON.stringify(clips)
      ) {
        clips = newClipsOrder;
        saveClips();
      } else if (
        newClipsOrder.length !== clips.length &&
        orderedIds.length === clips.length
      ) {
        console.warn(
          "Sortable resulted in mismatched clip count, re-rendering.",
        );
        renderClips();
      }
    },
  });
}

// ==========================================
// EVENT HANDLING
// ==========================================

function handleClipAction(e) {
  const target = e.target;
  const clipItem = target.closest(".clip-item");
  if (!clipItem) return;

  const id = clipItem.dataset.id;

  if (target.closest(".copy-btn")) {
    copyClip(id);
  } else if (target.closest(".open-in-iceoff-btn")) {
    openClipInIceoff(id);
  } else if (target.closest(".delete-btn")) {
    deleteClip(id);
  } else if (target.closest(".download-btn")) {
    downloadClipMedia(id);
  } else if (target.closest(".expand-image")) {
    const img = clipItem.querySelector(".clip-image");
    if (img) {
      expandImage(img.src);
    }
  }
}

function handleLibraryItemClick(type, content, itemElement) {
  const resolvedContent = content || itemElement?.dataset.content;
  if (!resolvedContent) {
    showToast("This Library item has no content.", "warning");
    return;
  }
  const clip = addClip({
    type,
    content: resolvedContent,
    name: itemElement?.dataset.name || itemElement?.dataset.filename,
    imageType: itemElement?.dataset.mimeType,
  });
  if (clip && !document.getElementById("clipboardTab")?.classList.contains("active")) {
    switchTab("clipboard");
  }
}

function setupEventListeners() {
  // Core clipboard events
  addToClipboardBtn?.addEventListener("click", addToClipboard);
  searchInput?.addEventListener("input", filterClips);
  clearSearchBtn?.addEventListener("click", clearSearch);
  clipsList?.addEventListener("click", (event) => {
    if (event.target.closest(".clear-clip-search-empty")) clearSearch();
  });
  textTypeBtn?.addEventListener("click", () => toggleInputType("text"));
  imageTypeBtn?.addEventListener("click", () => toggleInputType("image"));
  imageDropzone?.addEventListener("click", () => imageInput?.click());
  imageInput?.addEventListener("change", handleImageSelect);
  clearImageBtn?.addEventListener("click", clearImagePreview);
  toggleThemeBtn?.addEventListener("click", toggleTheme);
  clearAllBtn?.addEventListener("click", clearAllClips);
  exportClipsBtn?.addEventListener("click", showExportModal);
  closeModal?.addEventListener("click", hideExportModal);
  exportModal?.addEventListener("click", (e) => {
    if (e.target === exportModal) {
      hideExportModal();
    }
  });

  // Setup encryption export UI
  setupExportEncryptionUI();

  aiAssistBtn?.addEventListener("click", handleAiAssistClick);

  // API Settings button (\uD83D\uDD11) — opens api panel in shell or navigates standalone
  document
    .getElementById("apiSettingsBtn")
    ?.addEventListener("click", openApiSettings);

  // Setup AI Assist modal event listeners
  setupAiAssistEventListeners();

  // Tab events
  tabBtns?.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabName = btn.getAttribute("data-tab");
      switchTab(tabName);
    });
  });

  // Library events
  const libraryTab = document.getElementById("libraryTab");
  libraryTab?.addEventListener("click", (event) => {
    const item = event.target.closest(".library-item");
    // Skip if: clicking action buttons, in edit mode, OR it's an icon/asset item (handled separately)
    const isIconItem = item?.closest("#iconLibrary");
    if (
      item &&
      !event.target.closest(
        ".snippet-action-btn, .icon-action-btn, .snippet-edit-container",
      ) &&
      !isIconItem
    ) {
      const content = item.getAttribute("data-content");
      const type = item.getAttribute("data-type");
      // Check if this is an emoji item
      const isEmoji = item.closest("#emojiLibrary");
      if (isEmoji && content) {
        // Add emoji to vectorize batch input
        const batchInput = document.getElementById("emojiBatchPaste");
        if (batchInput) {
          // Add to input if not already there
          if (!batchInput.value.includes(content)) {
            batchInput.value = batchInput.value + content;
          }
          // Flash the input to show it was added
          batchInput.style.background = "rgba(139, 92, 246, 0.3)";
          setTimeout(() => (batchInput.style.background = ""), 200);
        }

        // Also send to SVG editor if in SVG mode
        if (emojiDestSvg) {
          const emojiName = item.dataset.emojiName || content;
          showToast(`Fetching vector "${emojiName}"...`, "info");
          fetchEmojiSvg(content).then((svgContent) => {
            if (svgContent) {
              const emojiMeta = {
                source: "Twemoji (Twitter Emoji)",
                keywords: (item.title || "")
                  .split("\n")
                  .filter((l) => l.startsWith("🏷️"))
                  .flatMap((l) => l.replace("🏷️ ", "").split(", ")),
                category:
                  (item.title || "")
                    .split("\n")
                    .filter((l) => l.startsWith("📁"))
                    .map((l) => l.replace("📁 ", ""))[0] || "",
                description: `${emojiName} emoji — vector version from Twemoji`,
              };
              sendToSvgEditor(svgContent, emojiName, emojiMeta);
              showToast(`Sending "${emojiName}" to SVG Editor`, "success");
            } else {
              showToast(`Could not find vector for "${content}"`, "error");
            }
          });
        }
        else {
          addClip({
            type: "text",
            content,
            name: item.dataset.emojiName || "Emoji",
          });
        }
        return;
      }
      // Only handle text snippets here - images/icons handled by iconLibraryContainer
      if (type === "text") {
        handleLibraryItemClick(type, content, item);
      }
    }
  });

  // Drag and drop events
  imageDropzone?.addEventListener("dragover", handleDragOver);
  imageDropzone?.addEventListener("dragleave", handleDragLeave);
  imageDropzone?.addEventListener("drop", handleDrop);
  document.addEventListener("paste", handlePaste);

  // Export events
  exportTextTxt?.addEventListener("click", () => exportTextClips("txt"));
  exportTextJson?.addEventListener("click", () => exportTextClips("json"));
  exportImagesIndividual?.addEventListener("click", exportImagesIndividually);

  // Clip action events
  clipsList?.addEventListener("click", handleClipAction);

  // Snippet events
  textSnippetsContainer?.addEventListener("click", handleSnippetActions);
  addSnippetBtn?.addEventListener("click", addNewSnippet);

  // Icon events
  const iconUploadInput = document.getElementById("iconUploadInput");
  const addIconBtn = document.getElementById("addIconBtn");
  const resetIconsBtn = document.getElementById("resetIconsBtn");
  const openCloudinaryBtn = document.getElementById("openCloudinaryBtn");
  const addLinkBtn = document.getElementById("addLinkBtn");

  addIconBtn?.addEventListener("click", () => iconUploadInput?.click());
  resetIconsBtn?.addEventListener("click", resetToDefaults);
  iconUploadInput?.addEventListener("change", handleIconUpload);
  openCloudinaryBtn?.addEventListener("click", openCloudinaryManager);
  addLinkBtn?.addEventListener("click", showLinkModal);

  // Icon library drag and drop
  iconLibraryContainer?.addEventListener("dragover", (e) => {
    e.preventDefault();
    iconLibraryContainer.classList.add("dropzone-active");
  });

  iconLibraryContainer?.addEventListener("dragleave", () => {
    iconLibraryContainer.classList.remove("dropzone-active");
  });

  iconLibraryContainer?.addEventListener("drop", (e) => {
    e.preventDefault();
    iconLibraryContainer.classList.remove("dropzone-active");

    if (e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files).filter((file) =>
        file.type.match(/image\/(png|jpeg|jpg|gif|webp)/),
      );

      if (files.length > 0) {
        processImageFiles(files);
      }
    }
  });

  // Icon and emoji click events
  iconLibraryContainer?.addEventListener("click", (e) => {
    const iconItem = e.target.closest(".library-item");
    const deleteBtn = e.target.closest(".delete-icon-btn");

    if (deleteBtn) {
      const iconId = deleteBtn.dataset.id;
      deleteIcon(iconId);
    } else if (iconItem && !e.target.closest("button")) {
      // Click on asset item → show fullscreen preview
      showAssetPreview(iconItem);
    }
  });

  // Move to folder events
  const moveSnippetsBtn = document.getElementById("moveSnippetsToFolder");
  const moveEmojisBtn = document.getElementById("moveEmojisToFolder");
  const moveIconsBtn = document.getElementById("moveIconsToFolder");

  moveSnippetsBtn?.addEventListener("click", moveSnippetsToFolder);
  moveEmojisBtn?.addEventListener("click", moveEmojisToFolder);
  moveIconsBtn?.addEventListener("click", moveIconsToFolder);

  // Vector Icon Events
  const iconSourceSelect = document.getElementById("iconSourceSelect");
  const vectorIconSearch = document.getElementById("vectorIconSearch");
  const addCustomVectorIconBtn = document.getElementById(
    "addCustomVectorIconBtn",
  );
  const vectorIconsLibrary = document.getElementById("vectorIconsLibrary");
  const toggleMultiSelectBtn = document.getElementById("toggleMultiSelectBtn");

  let isMultiSelectMode = false;
  const selectedIconIds = new Set();

  window.cancelBatchSelection = function () {
    document
      .querySelectorAll(".vector-icon-item.selected")
      .forEach((el) => el.classList.remove("selected"));
    selectedIconIds.clear();
    toggleMultiSelectBtn.textContent = "☑️";
  };

  toggleMultiSelectBtn?.addEventListener("click", () => {
    isMultiSelectMode = !isMultiSelectMode;
    toggleMultiSelectBtn.style.background = isMultiSelectMode
      ? "var(--primary-color)"
      : "";
    toggleMultiSelectBtn.style.color = isMultiSelectMode ? "white" : "";
    toggleMultiSelectBtn.textContent = isMultiSelectMode ? "✓" : "☑️";

    if (!isMultiSelectMode && selectedIconIds.size > 0) {
      // Send selected icons to smart-svg-editor when toggling OFF
      const selectedItems = [];
      document
        .querySelectorAll(".vector-icon-item.selected")
        .forEach((item) => {
          selectedItems.push({
            id:
              item.dataset.id ||
              item.querySelector(".delete-vector-btn")?.dataset.id,
            name: item.dataset.name || "icon",
            svg: item.dataset.content,
          });
        });

      if (selectedItems.length > 0) {
        openSmartSvgEditor(selectedItems);
      }

      // Clear selection
      cancelBatchSelection();
    } else if (!isMultiSelectMode) {
      // Just clear UI if no selection
      cancelBatchSelection();
    }
  });

  iconSourceSelect?.addEventListener("change", () => {
    // Reset state when source changes
    currentExternalIcons = [];
    displayedExternalIconsCount = 0;
    loadVectorIcons();
  });

  // Debounce search for external icons
  let searchTimeout;
  const clearVectorSearchBtn = document.getElementById("clearVectorSearchBtn");

  vectorIconSearch?.addEventListener("input", (e) => {
    const val = e.target.value;
    if (clearVectorSearchBtn) {
      clearVectorSearchBtn.style.display = val ? "flex" : "none";
      clearVectorSearchBtn.classList.toggle("visible", !!val);
    }

    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      if (ICON_SOURCES[iconSourceSelect.value]) {
        displayedExternalIconsCount = 0; // Reset pagination on search
      }
      loadVectorIcons();
    }, 200);
  });

  clearVectorSearchBtn?.addEventListener("click", () => {
    vectorIconSearch.value = "";
    clearVectorSearchBtn.style.display = "none";
    if (ICON_SOURCES[iconSourceSelect.value]) {
      displayedExternalIconsCount = 0;
    }
    loadVectorIcons();
    vectorIconSearch.focus();
  });

  addCustomVectorIconBtn?.addEventListener("click", addCustomVectorIcon);

  // Infinite scroll for vector library
  vectorIconsLibrary?.addEventListener("scroll", () => {
    const source = iconSourceSelect.value;
    if (!ICON_SOURCES[source]) return;

    if (
      vectorIconsLibrary.scrollTop + vectorIconsLibrary.clientHeight >=
      vectorIconsLibrary.scrollHeight - 50
    ) {
      const searchFilter =
        document.getElementById("vectorIconSearch")?.value || "";
      const terms = getSearchTerms(searchFilter);
      renderExternalIconsBatch(terms);
    }
  });

  vectorIconsLibrary?.addEventListener("click", async (e) => {
    const item = e.target.closest(".vector-icon-item");

    // Handle Multi-Select Click
    if (isMultiSelectMode && item && !e.target.closest("button")) {
      e.stopPropagation();
      e.preventDefault();

      item.classList.toggle("selected");

      // Try to find a stable ID
      let id = item.dataset.id;
      // For external icons, data-id might not be set directly, construct one
      if (!id && item.classList.contains("icon-card")) {
        id = `ext-${item.querySelector(".edit-vector-btn").dataset.prefix}-${item.dataset.name}`;
        item.dataset.id = id;
        // Ensure SVG content is accessible
        if (!item.dataset.content) {
          item.dataset.content =
            item.querySelector(".vector-preview").innerHTML;
        }
      }

      if (item.classList.contains("selected")) {
        selectedIconIds.add(id);
      } else {
        selectedIconIds.delete(id);
      }

      // Update toggle button to show count
      toggleMultiSelectBtn.textContent =
        selectedIconIds.size > 0 ? `✓${selectedIconIds.size}` : "✓";
      return;
    }
    // Also allow Ctrl+Click / Cmd+Click for multi-select even if mode is off
    else if ((e.ctrlKey || e.metaKey) && item && !e.target.closest("button")) {
      e.stopPropagation();
      e.preventDefault();

      // Auto-enable mode if not active
      if (!isMultiSelectMode) {
        toggleMultiSelectBtn.click();
      }

      item.classList.toggle("selected");
      let id = item.dataset.id;
      if (!id && item.classList.contains("icon-card")) {
        id = `ext-${item.querySelector(".edit-vector-btn").dataset.prefix}-${item.dataset.name}`;
        item.dataset.id = id;
        if (!item.dataset.content)
          item.dataset.content =
            item.querySelector(".vector-preview").innerHTML;
      }

      if (item.classList.contains("selected")) selectedIconIds.add(id);
      else selectedIconIds.delete(id);

      // Update toggle button to show count
      toggleMultiSelectBtn.textContent =
        selectedIconIds.size > 0 ? `✓${selectedIconIds.size}` : "✓";
      return;
    }

    // Handle custom icon delete
    if (e.target.closest(".delete-vector-btn")) {
      const id = e.target.closest(".delete-vector-btn").dataset.id;
      deleteVectorIcon(id);
      return;
    }

    // Handle icon editing
    if (e.target.closest(".edit-vector-btn")) {
      e.stopPropagation();
      const btn = e.target.closest(".edit-vector-btn");

      // Check if skeleton icon
      if (btn.dataset.skelId) {
        const item = btn.closest(".vector-icon-item");
        const svg = item?.dataset.content || "";
        const name = item?.dataset.name || btn.dataset.skelId;
        const skelId = btn.dataset.skelId;
        openSmartSvgEditor({
          id: `skel-${skelId}`,
          name: name,
          svg: svg,
          skelId: skelId,
        });
        return;
      }

      // Check if external
      if (btn.dataset.prefix) {
        const name = btn.dataset.name;
        const prefix = btn.dataset.prefix;
        const cacheKey = `${prefix}:${name}`;
        let svgContent = "";

        if (iconSvgCache.has(cacheKey)) {
          svgContent = iconSvgCache.get(cacheKey);
          openSmartSvgEditor({
            id: `ext-${prefix}-${name}`,
            name: name,
            svg: svgContent,
          });
        } else {
          const originalText = btn.textContent;
          btn.textContent = "...";
          try {
            const response = await fetch(
              `https://api.iconify.design/${prefix}/${name}.svg`,
            );
            if (response.ok) {
              svgContent = await response.text();
              iconSvgCache.set(cacheKey, svgContent);
              openSmartSvgEditor({
                id: `ext-${prefix}-${name}`,
                name: name,
                svg: svgContent,
              });
            }
          } catch (err) {
            showToast("Failed to load SVG", "error");
          }
          btn.textContent = originalText;
        }
      } else {
        // Local icon — pull the FULL custom-icon-library record so the
        // editor receives editorState/timeline/metadata/folder, not just
        // the rendered SVG. Without these fields the editor falls back to
        // parsing <desc id="smde-state"> from the SVG, which works for
        // settings but loses the original metadata + folder ownership and
        // can fail silently if the desc was stripped by an upstream tool.
        const item = btn.closest(".vector-icon-item");
        const svg = item.dataset.content;
        const name = item.dataset.name || "icon";
        const id = btn.dataset.id;
        let fullIcon = null;
        try {
          const stored = localStorage.getItem("custom-icon-library");
          if (stored) {
            const lib = JSON.parse(stored);
            fullIcon = lib.find((i) => i && i.id === id) || null;
          }
        } catch (err) {
          /* ignore — fall back to lean payload */
        }
        if (fullIcon) {
          openSmartSvgEditor({
            ...fullIcon,
            // Prefer the live SVG from the DOM (may include unsaved-thumb
            // edits via dataset.content) but keep editorState/timeline/
            // metadata/folder from the stored record.
            svg: svg || fullIcon.svg,
            name: name || fullIcon.name,
          });
        } else {
          openSmartSvgEditor({ id, name, svg });
        }
      }
      return;
    }

    // Handle icon click (copy or send to SVG editor)
    const iconItem = e.target.closest(".library-item");
    const iconCard = e.target.closest(".icon-card");

    // Handle local SVG item
    if (iconItem && !e.target.closest("button")) {
      const svgContent = iconItem.dataset.content;
      if (svgContent) {
        if (iconDestSvg) {
          const iconName = iconItem.dataset.name || "Icon";
          sendToSvgEditor(svgContent, iconName, {
            source: "clipboard-manager/icons",
            keywords: iconName.split(/[-_ ]+/).filter(Boolean),
            folder: iconItem.dataset.folder || "custom",
          });
          showToast("Sending to SVG Editor", "success");
        } else {
          addSvgToClips(svgContent, iconItem.dataset.name || "Icon");
        }
      }
    }
    // Handle external icon card
    else if (iconCard) {
      const name = iconCard.dataset.name;
      const prefix = iconCard.dataset.prefix;
      const cacheKey = `${prefix}:${name}`;

      // Check cache first
      if (iconSvgCache.has(cacheKey)) {
        const cachedSvg = iconSvgCache.get(cacheKey);
        if (iconDestSvg) {
          sendToSvgEditor(cachedSvg, name, {
            source: `Iconify/${prefix}`,
            keywords: name.split(/[-_ ]+/).filter(Boolean),
            description: `${name} icon from ${prefix} set`,
          });
          showToast(`Sending ${name} to SVG Editor`, "success");
        } else {
          addSvgToClips(cachedSvg, name);
        }
        return;
      }

      try {
        // Fetch SVG content individually if not in cache (fallback)
        const response = await fetch(
          `https://api.iconify.design/${prefix}/${name}.svg`,
        );
        if (response.ok) {
          const svgText = await response.text();
          iconSvgCache.set(cacheKey, svgText);
          if (iconDestSvg) {
            sendToSvgEditor(svgText, name, {
              source: `Iconify/${prefix}`,
              keywords: name.split(/[-_ ]+/).filter(Boolean),
              description: `${name} icon from ${prefix} set`,
            });
            showToast(`Sending ${name} to SVG Editor`, "success");
          } else {
            addSvgToClips(svgText, name);
          }
        } else {
          throw new Error("Failed to fetch SVG");
        }
      } catch (err) {
        console.error(err);
        showToast("Failed to copy SVG", "error");
      }
    } else if (e.target.closest(".delete-vector-btn")) {
      // Delete custom icon
      const id = e.target.closest(".delete-vector-btn").dataset.id;
      deleteVectorIcon(id);
    }
  });
}

// ==========================================
// SKELETON ICONS — Integrated into Icons Library
// ==========================================

const SKEL_ICONS_MANIFEST_PATH = "assets/widgets/icons/skel/skel-icons-manifest.json";
let skelIconsManifest = null;
let skelIconsCache = {}; // { iconId: svgString }

// Build skeleton icon list for vector icons grid
async function getSkelIconsList() {
  if (!skelIconsManifest) {
    try {
      const resp = await fetch(SKEL_ICONS_MANIFEST_PATH);
      if (!resp.ok) throw new Error("Manifest not found");
      skelIconsManifest = await resp.json();
    } catch (e) {
      console.warn("[SkelIcons] Manifest not found:", e);
      return [];
    }
  }
  const customOverrides = JSON.parse(
    localStorage.getItem("skelCustomIcons") || "{}",
  );
  const icons = [];
  for (const [iconId, iconData] of Object.entries(skelIconsManifest.icons)) {
    const isCustom = !!customOverrides[iconId];
    // Use custom SVG if available, otherwise load from file
    let svg = customOverrides[iconId] || skelIconsCache[iconId] || "";
    icons.push({
      id: `skel-${iconId}`,
      name: iconData.label,
      source: "skeleton",
      section: iconData.section,
      skelId: iconId,
      isCustom: isCustom,
      svg: svg,
      filePath: skelIconsManifest.basePath + iconData.file,
    });
  }
  return icons;
}

// Fetch SVG content for a skeleton icon from its file
async function fetchSkelIconSvg(icon) {
  if (icon.svg) return icon.svg;
  try {
    const resp = await fetch(icon.filePath);
    if (resp.ok) {
      const svg = await resp.text();
      skelIconsCache[icon.skelId] = svg;
      return svg;
    }
  } catch (e) {
    /* ignore */
  }
  return "";
}

// Push icon update to Smart SVG Editor via postMessage
function pushSkelIconToEditor(iconId, svgContent) {
  const frames = document.querySelectorAll("iframe");
  for (const frame of frames) {
    try {
      frame.contentWindow.postMessage(
        {
          type: "SKEL_ICON_UPDATE",
          iconId: iconId,
          svgContent: svgContent,
        },
        "*",
      );
    } catch (e) {
      /* cross-origin, skip */
    }
  }
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "SKEL_ICON_UPDATE",
        iconId: iconId,
        svgContent: svgContent,
      },
      "*",
    );
  }
}

// Reset all custom skeleton icon overrides
function resetSkelIconOverrides() {
  if (!confirm("Reset all skeleton icons to defaults?")) return;
  localStorage.removeItem("skelCustomIcons");
  skelIconsCache = {};
  pushSkelIconToEditor("__reset_all", null);
  loadVectorIcons();
}

// Listen for icon list responses
window.addEventListener("message", function (e) {
  if (e.data && e.data.type === "SKEL_ICON_LIST_RESPONSE") {
    console.log("[ClipboardMgr] Received icon list from editor:", e.data.icons);
  }
});

// ==========================================
// VECTOR ICONS MANAGER
// ==========================================
const DEFAULT_VECTOR_ICONS = [
  {
    id: "icon-home",
    name: "Home",
    source: "lucide",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  },
  {
    id: "icon-user",
    name: "User",
    source: "lucide",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  },
  {
    id: "icon-settings",
    name: "Settings",
    source: "lucide",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
  },
  {
    id: "icon-heart",
    name: "Heart",
    source: "heroicons",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
  },
  {
    id: "icon-star",
    name: "Star",
    source: "phosphor",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  },
];

const CUSTOM_ICON_LIBRARY_KEY = "custom-icon-library";
const ICON_SVG_INLINE_LIMIT = 12000;

function readCustomIconLibrary() {
  const stored = localStorage.getItem(CUSTOM_ICON_LIBRARY_KEY);
  return stored ? JSON.parse(stored) : [];
}

function normalizeSvgForStorage(svgCode) {
  if (typeof svgCode !== "string") return "";
  return svgCode
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!--([\s\S]*?)-->/g, "")
    .replace(/>\s+</g, "><")
    .replace(/\s{2,}/g, " ")
    .trim();
}

async function resolveIconSvgContent(icon) {
  if (!icon) return "";
  if (typeof icon.svg === "string" && icon.svg.includes("<svg")) {
    return icon.svg;
  }
  if (icon.svgRef === "idb" && icon.id) {
    const payload = await idbIconSvgPayloads.get(icon.id);
    if (payload && payload.includes("<svg")) {
      icon.svg = payload;
      return payload;
    }
  }
  return "";
}

async function persistCustomIconLibrary(customIcons, context = "icons") {
  const prepared = (Array.isArray(customIcons) ? customIcons : []).map(
    (icon) => {
      const normalized = { ...icon };
      if (
        typeof normalized.svg === "string" &&
        normalized.svg.includes("<svg")
      ) {
        normalized.svg = normalizeSvgForStorage(normalized.svg);
      }
      return normalized;
    },
  );

  const commit = () => {
    localStorage.setItem(CUSTOM_ICON_LIBRARY_KEY, JSON.stringify(prepared));
    customIcons.splice(0, customIcons.length, ...prepared);
  };

  try {
    commit();
    return true;
  } catch (error) {
    if (!error || error.name !== "QuotaExceededError") {
      throw error;
    }

    const candidates = prepared
      .map((icon, index) => ({ index, size: (icon.svg || "").length }))
      .filter((entry) => entry.size > ICON_SVG_INLINE_LIMIT)
      .sort((a, b) => b.size - a.size);

    for (const entry of candidates) {
      const icon = prepared[entry.index];
      if (!icon.id) {
        icon.id = `custom-${Date.now()}-${entry.index}`;
      }

      const rawSvg = icon.svg || "";
      if (!rawSvg.includes("<svg")) continue;

      const saved = await idbIconSvgPayloads.set(icon.id, rawSvg);
      if (!saved) continue;

      icon.svg = "";
      icon.svgRef = "idb";

      try {
        commit();
        showToast(`Large SVG moved to IndexedDB (${context})`, "info");
        return true;
      } catch (retryError) {
        if (!retryError || retryError.name !== "QuotaExceededError") {
          throw retryError;
        }
      }
    }

    showToast(
      "Storage limit reached. Use smaller SVG payload or remove old icons.",
      "error",
    );
    return false;
  }
}

function getStoredVectorIcons() {
  const custom = readCustomIconLibrary();
  // Combine defaults with custom
  return [...DEFAULT_VECTOR_ICONS, ...custom];
}

// Global state for external icons
let currentExternalIcons = [];
let filteredExternalIcons = [];
let displayedExternalIconsCount = 0;
const ICONS_BATCH_SIZE = 50;
const ICON_SOURCES = {
  // Iconify prefixes
  lucide: "lucide",
  "heroicons-outline": "heroicons-outline",
  ph: "ph",
  tabler: "tabler",
};

const FALLBACK_ICON_LISTS = {
  lucide: [
    "home",
    "user",
    "settings",
    "search",
    "menu",
    "x",
    "arrow-right",
    "arrow-left",
    "chevron-down",
    "check",
    "calendar",
    "clock",
    "trash",
    "edit",
    "upload",
    "download",
    "image",
    "camera",
    "video",
    "mic",
    "volume-2",
    "sun",
    "moon",
    "star",
    "heart",
    "mail",
    "phone",
    "map-pin",
    "lock",
    "unlock",
    "eye",
    "eye-off",
    "refresh-cw",
    "plus",
    "minus",
    "alert-circle",
    "info",
    "help-circle",
    "external-link",
    "share",
    "copy",
    "clipboard",
    "file",
    "folder",
    "save",
    "printer",
    "grid",
    "list",
    "filter",
    "more-horizontal",
  ],
  "heroicons-outline": [
    "home",
    "user",
    "cog-6-tooth",
    "magnifying-glass",
    "bars-3",
    "x-mark",
    "arrow-right",
    "arrow-left",
    "chevron-down",
    "check",
    "calendar",
    "clock",
    "trash",
    "pencil",
    "arrow-up-tray",
    "arrow-down-tray",
    "photo",
    "camera",
    "video-camera",
    "microphone",
    "speaker-wave",
    "sun",
    "moon",
    "star",
    "heart",
    "envelope",
    "phone",
    "map-pin",
    "lock-closed",
    "lock-open",
    "eye",
    "eye-slash",
    "arrow-path",
    "plus",
    "minus",
    "exclamation-circle",
    "information-circle",
    "question-mark-circle",
    "arrow-top-right-on-square",
    "share",
    "clipboard-document",
    "clipboard",
    "document",
    "folder",
    "bookmark",
    "printer",
    "squares-2x2",
    "list-bullet",
    "funnel",
    "ellipsis-horizontal",
  ],
  ph: [
    "house",
    "user",
    "gear",
    "magnifying-glass",
    "list",
    "x",
    "arrow-right",
    "arrow-left",
    "caret-down",
    "check",
    "calendar",
    "clock",
    "trash",
    "pencil",
    "upload",
    "download",
    "image",
    "camera",
    "video",
    "microphone",
    "speaker-high",
    "sun",
    "moon",
    "star",
    "heart",
    "envelope",
    "phone",
    "map-pin",
    "lock",
    "lock-open",
    "eye",
    "eye-slash",
    "arrows-clockwise",
    "plus",
    "minus",
    "warning-circle",
    "info",
    "question",
    "arrow-square-out",
    "share-network",
    "copy",
    "clipboard",
    "file",
    "folder",
    "floppy-disk",
    "printer",
    "squares-four",
    "list-bullets",
    "funnel",
    "dots-three",
  ],
  tabler: [
    "home",
    "user",
    "settings",
    "search",
    "menu-2",
    "x",
    "arrow-right",
    "arrow-left",
    "chevron-down",
    "check",
    "calendar",
    "clock",
    "trash",
    "pencil",
    "upload",
    "download",
    "photo",
    "camera",
    "video",
    "microphone",
    "volume",
    "sun",
    "moon",
    "star",
    "heart",
    "mail",
    "phone",
    "map-pin",
    "lock",
    "lock-open",
    "eye",
    "eye-off",
    "refresh",
    "plus",
    "minus",
    "alert-circle",
    "info-circle",
    "help",
    "external-link",
    "share",
    "copy",
    "clipboard",
    "file",
    "folder",
    "device-floppy",
    "printer",
    "grid-dots",
    "list",
    "filter",
    "dots",
  ],
};

const iconSvgCache = new Map();

// Intelligent search synonyms
const ICON_SYNONYMS = {
  home: ["house", "residence", "main"],
  house: ["home"],
  search: ["find", "lookup", "magnify", "glass"],
  find: ["search"],
  settings: ["gear", "cog", "preferences", "options", "adjust"],
  gear: ["settings"],
  cog: ["settings"],
  mail: ["email", "envelope", "message", "send", "post"],
  email: ["mail"],
  user: ["person", "profile", "account", "avatar", "human"],
  person: ["user"],
  star: ["favorite", "bookmark", "rate", "save", "like"],
  favorite: ["star", "heart"],
  heart: ["love", "like"],
  love: ["heart"],
  pencil: ["edit", "write", "pen", "update"],
  edit: ["pencil"],
  trash: ["delete", "remove", "bin", "discard"],
  delete: ["trash"],
  image: ["photo", "picture", "gallery"],
  photo: ["image"],
  video: ["movie", "film", "camera"],
  menu: ["hamburger", "list", "options"],
  arrow: ["direction", "pointer", "chevron"],
  lock: ["secure", "password", "protect"],
  unlock: ["open"],
};

function getSearchTerms(query) {
  const lower = query.toLowerCase().trim();
  if (!lower) return [];
  // Get direct match and synonyms
  const synonyms = ICON_SYNONYMS[lower] || [];
  // Also check if query is a partial match for any key in synonyms (reverse lookup optional, but simple is better for speed)
  return [lower, ...synonyms];
}

function highlightText(text, terms) {
  if (!terms || terms.length === 0 || !text) return text;
  // Create regex that matches any of the terms (case insensitive)
  try {
    const sortedTerms = [...terms].sort((a, b) => b.length - a.length); // Match longest first
    const pattern = new RegExp(
      `(${sortedTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
      "gi",
    );
    return text.replace(pattern, '<span class="highlight-match">$1</span>');
  } catch (e) {
    return text;
  }
}

async function fetchExternalIconList(source) {
  const prefix = ICON_SOURCES[source];
  if (!prefix) return [];

  const cacheKey = `icon_list_${prefix}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  try {
    // Fetch list from Iconify API
    const response = await fetch(
      `https://api.iconify.design/collection?prefix=${prefix}`,
    );

    if (!response.ok) throw new Error("Network response was not ok");

    const data = await response.json();

    // Iconify returns lists in 'uncategorized' or 'categories'
    let icons = [];
    if (data.uncategorized) {
      icons = [...data.uncategorized];
    }
    if (data.categories) {
      Object.values(data.categories).forEach((catIcons) => {
        icons = [...icons, ...catIcons];
      });
    }

    // If list is empty but API worked (or just aliases), try using our fallback as a safety net
    if (icons.length === 0) {
      console.warn("Iconify API returned empty list, using fallback.");
      icons = FALLBACK_ICON_LISTS[source] || [];
    }

    sessionStorage.setItem(cacheKey, JSON.stringify(icons));
    return icons;
  } catch (e) {
    console.error("Failed to fetch icon list, using fallback", e);
    // Use curated fallback list on error
    const fallback = FALLBACK_ICON_LISTS[source];
    if (fallback) {
      showToast(`Using offline ${source} icons`, "info");
      return fallback;
    }
    return null; // Return null to indicate failure vs empty list
  }
}

async function loadVectorIcons() {
  const container = document.getElementById("vectorIconsLibrary");
  const sourceFilter =
    document.getElementById("iconSourceSelect")?.value || "all";
  const searchQuery = document.getElementById("vectorIconSearch")?.value || "";
  const searchFilter = searchQuery.toLowerCase().trim();
  const countBadge = document.getElementById("vectorIconsCount");
  const statusDiv = document.getElementById("vectorSearchStatus");

  if (!container) return;

  // Get search terms (with synonyms)
  const searchTerms = getSearchTerms(searchFilter);
  const hasSearch = searchFilter.length > 0;

  // Update status
  if (statusDiv) {
    if (hasSearch) {
      statusDiv.style.display = "block";
      statusDiv.innerHTML =
        `Searching: <b>${searchFilter}</b>` +
        (searchTerms.length > 1
          ? ` (+${searchTerms.length - 1} synonyms)`
          : "");
    } else {
      statusDiv.style.display = "none";
    }
  }

  // Handle External Sources (Iconify)
  if (ICON_SOURCES[sourceFilter]) {
    container.classList.add("external-icon-grid");
    container.style.display = "grid";

    // Load data if needed
    if (
      currentExternalIcons.length === 0 ||
      container.dataset.source !== sourceFilter
    ) {
      container.dataset.source = sourceFilter;
      container.innerHTML = `
                <div class="icon-spinner">
                    <div class="spinner-circle"></div>
                    <span>Fetching ${sourceFilter} icons...</span>
                </div>
            `;

      const iconNames = await fetchExternalIconList(sourceFilter);

      if (iconNames === null) {
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 20px; color: #ef4444;">Unable to load icons. Check your connection.</div>`;
        return;
      }

      currentExternalIcons = iconNames.map((name) => ({
        name: name,
        prefix: ICON_SOURCES[sourceFilter],
      }));

      displayedExternalIconsCount = 0;
    }

    // Filter using intelligent matching
    filteredExternalIcons = currentExternalIcons;
    if (hasSearch) {
      filteredExternalIcons = currentExternalIcons.filter((icon) => {
        const name = icon.name.toLowerCase();
        return searchTerms.some((term) => name.includes(term));
      });
    }

    // Update UI Counts
    if (countBadge) countBadge.textContent = filteredExternalIcons.length;
    if (statusDiv && hasSearch) {
      statusDiv.innerHTML += ` • Found ${filteredExternalIcons.length} matches`;
    }

    if (displayedExternalIconsCount === 0) {
      container.innerHTML = "";
    }

    renderExternalIconsBatch(searchTerms);
    return;
  }

  // Handle Skeleton source
  if (sourceFilter === "skeleton") {
    container.classList.remove("external-icon-grid");
    container.removeAttribute("data-source");
    container.innerHTML = "";

    const skelIcons = await getSkelIconsList();
    let filtered = skelIcons;

    if (hasSearch) {
      filtered = filtered.filter((icon) => {
        const name = icon.name.toLowerCase();
        const section = (icon.section || "").toLowerCase();
        return searchTerms.some(
          (term) => name.includes(term) || section.includes(term),
        );
      });
    }

    if (countBadge) countBadge.textContent = filtered.length;
    if (statusDiv && hasSearch) {
      statusDiv.innerHTML += ` • Found ${filtered.length} skeleton icons`;
    }

    if (filtered.length === 0) {
      container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 15px; color: var(--text-muted); font-size: 11px;">No skeleton icons matching "${searchFilter}".</div>`;
      return;
    }

    // Add reset button at top
    const resetBar = document.createElement("div");
    resetBar.style.cssText =
      "grid-column: 1/-1; display: flex; gap: 4px; padding: 2px 0 4px; border-bottom: 1px solid var(--border-color); margin-bottom: 4px;";
    resetBar.innerHTML = `
            <span style="font-size: 9px; color: var(--text-muted); flex: 1;">Click ✎ to open in SVG Editor. Save replaces the icon.</span>
            <button class="small-icon-btn" onclick="resetSkelIconOverrides()" title="Reset all to defaults" style="font-size: 9px; padding: 2px 6px;">Reset All</button>
        `;
    container.appendChild(resetBar);

    for (const icon of filtered) {
      // Fetch SVG if not loaded
      if (!icon.svg) {
        icon.svg = await fetchSkelIconSvg(icon);
      }
      const div = document.createElement("div");
      div.className =
        "library-item vector-icon-item" + (icon.isCustom ? " selected" : "");
      div.dataset.id = icon.id;
      div.dataset.content = icon.svg;
      div.dataset.type = "svg";
      div.dataset.name = icon.name;
      div.dataset.skelId = icon.skelId;
      div.title = `${icon.name} (${icon.skelId})${icon.isCustom ? " [customized]" : ""}\n${icon.section}`;

      const displayName = hasSearch
        ? highlightText(icon.name, searchTerms)
        : icon.name;
      const customBadge = icon.isCustom
        ? '<span style="position:absolute;top:-2px;right:-2px;font-size:6px;background:#8b5cf6;color:white;border-radius:50%;width:10px;height:10px;display:flex;align-items:center;justify-content:center;">✎</span>'
        : "";

      div.innerHTML = `
                <div class="vector-preview" style="position:relative;">${icon.svg}${customBadge}</div>
                <div class="vector-label">${displayName}</div>
                <button class="edit-vector-btn" data-id="${icon.id}" data-skel-id="${icon.skelId}" title="Edit in SVG Editor">✎</button>
            `;
      container.appendChild(div);
    }
    return;
  }

  // Handle Local Sources
  container.classList.remove("external-icon-grid");
  container.removeAttribute("data-source");
  container.innerHTML = "";

  const icons = getStoredVectorIcons();
  // Also include skeleton icons when showing "all"
  let skelIcons = [];
  if (sourceFilter === "all") {
    skelIcons = await getSkelIconsList();
    for (const si of skelIcons) {
      if (!si.svg) si.svg = await fetchSkelIconSvg(si);
    }
  }
  let allIcons = [...icons, ...skelIcons];
  let filtered = allIcons;

  if (sourceFilter !== "all") {
    // Exclude iconify sources from "all" or specific filter for local
    const iconifyKeys = Object.keys(ICON_SOURCES);
    filtered = filtered.filter(
      (icon) =>
        icon.source === sourceFilter ||
        (sourceFilter === "custom" && !iconifyKeys.includes(icon.source)),
    );
  }

  // Apply custom folder filter
  const activeFolder = getActiveIconFolder();
  if (activeFolder && activeFolder.startsWith("folder-")) {
    filtered = filtered.filter((icon) => icon.folder === activeFolder);
  }

  if (hasSearch) {
    filtered = filtered.filter((icon) => {
      const name = icon.name.toLowerCase();
      return searchTerms.some((term) => name.includes(term));
    });
  }

  if (countBadge) countBadge.textContent = filtered.length;

  if (filtered.length === 0) {
    container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 15px; color: var(--text-muted); font-size: 11px;">No icons found matching "${searchFilter}".</div>`;
    return;
  }

  for (const icon of filtered) {
    if (!icon.svg || icon.svgRef === "idb") {
      await resolveIconSvgContent(icon);
    }

    const div = document.createElement("div");
    div.className =
      "library-item vector-icon-item" +
      (icon.source === "skeleton" && icon.isCustom ? " selected" : "");
    div.dataset.id = icon.id;
    div.dataset.content = icon.svg;
    div.dataset.type = "svg";
    div.dataset.name = icon.name;
    if (icon.skelId) div.dataset.skelId = icon.skelId;
    div.dataset.added = icon.id.includes("-") ? icon.id.split("-")[1] : 0;
    div.title = `${icon.name} (${icon.source})`;

    // Make draggable for folder organization
    div.draggable = true;
    div.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", icon.id);
      e.dataTransfer.effectAllowed = "move";
      div.classList.add("dragging");
    });
    div.addEventListener("dragend", () => {
      div.classList.remove("dragging");
    });

    const isCustomLocal =
      !DEFAULT_VECTOR_ICONS.some((d) => d.id === icon.id) &&
      icon.source !== "skeleton";
    const deleteBtn = isCustomLocal
      ? `<button class="delete-vector-btn" data-id="${icon.id}">×</button>`
      : "";
    const infoEditBtn = isCustomLocal
      ? `<button class="info-edit-btn" data-id="${icon.id}" onclick="event.stopPropagation(); openIconEditPopup('${icon.id}', this)" title="Edit name/tags">ℹ</button>`
      : "";
    const editBtn =
      icon.source === "skeleton"
        ? `<button class="edit-vector-btn" data-id="${icon.id}" data-skel-id="${icon.skelId}" title="Edit in SVG Editor">✎</button>`
        : `<button class="edit-vector-btn" data-id="${icon.id}" title="Edit SVG">✎</button>`;

    const displayName = hasSearch
      ? highlightText(icon.name, searchTerms)
      : icon.name;

    div.innerHTML = `
            <div class="vector-preview">${icon.svg}</div>
            <div class="vector-label">${displayName}</div>
            ${infoEditBtn}
            ${deleteBtn}
            ${editBtn}
        `;

    container.appendChild(div);
  }
}

async function renderExternalIconsBatch(searchTerms = []) {
  const container = document.getElementById("vectorIconsLibrary");
  if (!container) return;

  const start = displayedExternalIconsCount;
  const end = Math.min(start + ICONS_BATCH_SIZE, filteredExternalIcons.length);

  if (start >= filteredExternalIcons.length && filteredExternalIcons.length > 0)
    return;

  if (filteredExternalIcons.length === 0) {
    container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 15px; color: var(--text-muted); font-size: 11px;">No icons match your search.</div>`;
    return;
  }

  // Prepare batch fetching for icons not in cache
  const iconsToRender = filteredExternalIcons.slice(start, end);
  const prefix = iconsToRender[0].prefix;
  const missingIcons = iconsToRender.filter(
    (icon) => !iconSvgCache.has(`${prefix}:${icon.name}`),
  );

  if (missingIcons.length > 0) {
    // Fetch missing icons in batch
    const iconNames = missingIcons.map((i) => i.name).join(",");
    try {
      const response = await fetch(
        `https://api.iconify.design/${prefix}.json?icons=${iconNames}`,
      );
      if (response.ok) {
        const data = await response.json();
        if (data.icons) {
          Object.entries(data.icons).forEach(([name, iconData]) => {
            const body = iconData.body;
            const width = iconData.width || data.width || 24;
            const height = iconData.height || data.height || 24;
            // Build proper SVG string
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="24" height="24" fill="currentColor">${body}</svg>`;
            iconSvgCache.set(`${prefix}:${name}`, svg);
          });
        }
      }
    } catch (e) {
      console.error("Batch fetch failed", e);
    }
  }

  const fragment = document.createDocumentFragment();

  for (let i = start; i < end; i++) {
    const icon = filteredExternalIcons[i];
    const cacheKey = `${prefix}:${icon.name}`;
    const card = document.createElement("div");
    card.className = "icon-card vector-icon-item";
    card.title = `${icon.name}\nClick to copy SVG`;
    card.dataset.name = icon.name;
    card.dataset.prefix = prefix;

    // Highlight matches
    const displayName =
      searchTerms.length > 0
        ? highlightText(icon.name, searchTerms)
        : icon.name;

    // Use cached SVG if available, otherwise use img tag as fallback (will trigger individual fetch)
    let iconContent = "";
    if (iconSvgCache.has(cacheKey)) {
      // Use SVG directly
      iconContent = iconSvgCache.get(cacheKey);
    } else {
      // Fallback to image tag
      iconContent = `<img src="https://api.iconify.design/${prefix}/${icon.name}.svg" alt="${icon.name}" loading="lazy">`;
    }

    card.innerHTML = `
            <div class="vector-preview">${iconContent}</div>
            <span class="vector-label">${displayName}</span>
            <button class="edit-vector-btn" data-name="${icon.name}" data-prefix="${prefix}" title="Edit SVG">✎</button>
        `;

    fragment.appendChild(card);
  }

  container.appendChild(fragment);
  displayedExternalIconsCount = end;
}

function addCustomVectorIcon() {
  // Open popup for adding new icon (no iconId = new mode)
  openIconEditPopup(null, document.getElementById("addCustomVectorIconBtn"));
}

// Open popup for editing icon name/tags or adding new icon
// If iconId is null = add new mode, otherwise edit existing
let activeIconEditPopup = null;
window.openIconEditPopup = async function (iconId, triggerEl) {
  // Close any existing popup
  if (activeIconEditPopup) {
    activeIconEditPopup.remove();
    activeIconEditPopup = null;
  }

  // Get existing icon data if editing
  let existingIcon = null;
  if (iconId) {
    const customIcons = readCustomIconLibrary();
    existingIcon = customIcons.find((i) => i.id === iconId);
    if (existingIcon && (!existingIcon.svg || existingIcon.svgRef === "idb")) {
      await resolveIconSvgContent(existingIcon);
    }
  }

  const isNew = !existingIcon;
  const title = isNew
    ? "➕ Add New Icon"
    : `✏️ Edit: ${existingIcon?.name || "Icon"}`;

  // Create popup
  const popup = document.createElement("div");
  popup.className = "folder-paste-input"; // Reuse the same CSS class
  popup.innerHTML = `
        <h4>${title}</h4>
        <textarea id="iconSvgPaste" placeholder="${isNew ? "Paste SVG code here..." : "Paste new SVG to replace (or leave empty to keep current)"}">${isNew ? "" : existingIcon?.svg || ""}</textarea>
        <div class="paste-actions">
            <input type="text" id="iconEditName" placeholder="Icon name" value="${existingIcon?.name || ""}">
            <input type="text" id="iconEditTags" placeholder="Tags (comma-separated)" value="${(existingIcon?.tags || []).join(", ")}">
        </div>
        <div class="paste-actions" style="margin-top: 8px;">
            <button onclick="pasteFromClipboardToIconPopup()" title="Read clipboard">📋 Paste</button>
            <button onclick="document.getElementById('iconLoadFileInput').click()" title="${isNew ? "Load one or many .svg files from disk" : "Replace SVG from disk"}">📁 Load file${isNew ? "s" : ""}</button>
            <input type="file" id="iconLoadFileInput" accept=".svg,image/svg+xml" ${isNew ? "multiple" : ""} style="display:none;" onchange="loadIconFilesIntoPopup(this, '${iconId || ""}')">
            <button onclick="saveIconFromPopup('${iconId || ""}')" style="background: #10b981;">${isNew ? "➕ Add" : "💾 Save"}</button>
            <button onclick="closeIconEditPopup()" style="background: rgba(255,255,255,0.1);">✕</button>
        </div>
    `;

  // Position near trigger element
  const rect = triggerEl?.getBoundingClientRect() || {
    bottom: window.innerHeight / 2,
    left: window.innerWidth / 2,
  };
  popup.style.top = Math.min(rect.bottom + 8, window.innerHeight - 250) + "px";
  popup.style.left = Math.min(rect.left, window.innerWidth - 320) + "px";

  document.body.appendChild(popup);
  activeIconEditPopup = popup;

  // Focus appropriate field
  setTimeout(() => {
    const focusEl = isNew
      ? popup.querySelector("textarea")
      : popup.querySelector("#iconEditName");
    focusEl?.focus();
  }, 50);

  // Close on outside click
  setTimeout(() => {
    document.addEventListener("click", closeIconEditOnOutside);
  }, 100);
};

function closeIconEditOnOutside(e) {
  if (
    activeIconEditPopup &&
    !activeIconEditPopup.contains(e.target) &&
    !e.target.closest(".info-edit-btn")
  ) {
    closeIconEditPopup();
  }
}

window.closeIconEditPopup = function () {
  if (activeIconEditPopup) {
    activeIconEditPopup.remove();
    activeIconEditPopup = null;
  }
  document.removeEventListener("click", closeIconEditOnOutside);
};

// Paste from clipboard into icon popup
window.pasteFromClipboardToIconPopup = async function () {
  try {
    const text = await navigator.clipboard.readText();
    const textarea = document.getElementById("iconSvgPaste");
    if (textarea && text) {
      if (text.includes("<svg")) {
        textarea.value = text;
        showToast("SVG pasted from clipboard", "success");
      } else {
        showToast("No SVG found in clipboard", "warning");
      }
    }
  } catch (e) {
    showToast("Clipboard access denied", "error");
  }
};

// Load .svg file(s) from disk into the icon popup.
// Edit mode (iconId set): single file replaces the textarea SVG.
// Add mode: first file fills the textarea (for review/naming/tagging),
// any extra selected files are imported directly into the current folder
// with their filename as the icon name.
window.loadIconFilesIntoPopup = async function (input, iconId) {
  const files = Array.from(input?.files || []);
  if (!files.length) return;

  const readSvg = (file) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const txt = String(r.result || "");
        if (!txt.includes("<svg")) {
          reject(new Error(`${file.name} is not a valid SVG`));
        } else {
          resolve(txt);
        }
      };
      r.onerror = () => reject(r.error || new Error("Read failed"));
      r.readAsText(file);
    });

  const baseName = (f) => (f.name || "icon").replace(/\.svg$/i, "").trim();

  try {
    const isEdit = !!iconId;
    if (isEdit) {
      const svg = await readSvg(files[0]);
      const ta = document.getElementById("iconSvgPaste");
      if (ta) ta.value = svg;
      const nameInput = document.getElementById("iconEditName");
      if (nameInput && !nameInput.value.trim()) {
        nameInput.value = baseName(files[0]);
      }
      showToast(`Loaded ${files[0].name}`, "success");
    } else {
      const first = files[0];
      const firstSvg = await readSvg(first);
      const ta = document.getElementById("iconSvgPaste");
      const nameInput = document.getElementById("iconEditName");
      if (ta) ta.value = firstSvg;
      if (nameInput && !nameInput.value.trim()) {
        nameInput.value = baseName(first);
      }

      const extras = files.slice(1);
      if (extras.length) {
        const customIcons = readCustomIconLibrary();
        const activeFolder = getActiveIconFolder();
        const folder =
          activeFolder && activeFolder.startsWith("folder-")
            ? activeFolder
            : "custom";

        let imported = 0;
        let skipped = 0;
        for (const f of extras) {
          try {
            const svg = await readSvg(f);
            customIcons.push({
              id: `custom-${Date.now()}-${imported}`,
              name: baseName(f),
              source: "custom",
              svg,
              tags: [],
              folder,
            });
            imported++;
          } catch (err) {
            console.warn("[loadIconFiles] skip", f.name, err);
            skipped++;
          }
        }
        await persistCustomIconLibrary(customIcons, "bulk import");
        loadVectorIcons();
        showToast(
          `Loaded ${first.name} + imported ${imported} more${skipped ? ` (${skipped} skipped)` : ""}`,
          "success",
        );
      } else {
        showToast(`Loaded ${first.name}`, "success");
      }
    }
  } catch (e) {
    console.error("[loadIconFiles]", e);
    showToast(e.message || "Failed to load file(s)", "error");
  } finally {
    if (input) input.value = "";
  }
};

// Save icon from popup (add new or update existing)
window.saveIconFromPopup = async function (iconId) {
  const nameInput = document.getElementById("iconEditName");
  const tagsInput = document.getElementById("iconEditTags");
  const svgTextarea = document.getElementById("iconSvgPaste");

  const name = nameInput?.value?.trim() || `icon-${Date.now()}`;
  const tags =
    tagsInput?.value
      ?.split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean) || [];

  const customIcons = readCustomIconLibrary();

  if (iconId) {
    // Update existing
    const icon = customIcons.find((i) => i.id === iconId);
    if (icon) {
      icon.name = name;
      icon.tags = tags;
      // Update SVG if new code provided
      const svgCode = svgTextarea?.value?.trim();
      if (svgCode && svgCode.includes("<svg")) {
        icon.svg = svgCode;
        delete icon.svgRef;
      }
      const saved = await persistCustomIconLibrary(customIcons, "update icon");
      if (!saved) return;
      showToast(`Updated "${name}"`, "success");
    }
  } else {
    // Add new
    const svgCode = svgTextarea?.value?.trim();
    if (!svgCode || !svgCode.includes("<svg")) {
      showToast("Please paste valid SVG code", "warning");
      return;
    }

    const activeFolder = getActiveIconFolder();
    customIcons.push({
      id: `custom-${Date.now()}`,
      name: name,
      source: "custom",
      svg: svgCode,
      tags: tags,
      folder:
        activeFolder && activeFolder.startsWith("folder-")
          ? activeFolder
          : "custom",
    });
    const saved = await persistCustomIconLibrary(customIcons, "add icon");
    if (!saved) return;
    showToast(`Added "${name}"`, "success");
  }

  closeIconEditPopup();
  loadVectorIcons();
};

async function deleteVectorIcon(id) {
  if (!confirm("Delete this custom icon?")) return;

  let customIcons = readCustomIconLibrary();
  customIcons = customIcons.filter((icon) => icon.id !== id);

  await idbIconSvgPayloads.delete(id);
  const saved = await persistCustomIconLibrary(customIcons, "delete icon");
  if (!saved) return;
  loadVectorIcons();
  showToast("Icon deleted", "info");
}

// ==========================================
// DESTINATION TOGGLES — Clipboard vs SVG Editor
// ==========================================

let emojiDestSvg = false; // false = Clips, true = SVG editor
let iconDestSvg = false;

window.toggleEmojiDest = function () {
  emojiDestSvg = !emojiDestSvg;
  const btn = document.getElementById("emojiDestToggle");
  if (btn) {
    btn.classList.toggle("active-svg", emojiDestSvg);
    btn.querySelector(".dest-icon").textContent = emojiDestSvg ? "🎨" : "📋";
    btn.title = emojiDestSvg
      ? "Mode: Send to SVG Editor (click to switch to Clipboard)"
      : "Mode: Add to Clips (click to switch to SVG Editor)";
  }
};

window.toggleIconDest = function () {
  iconDestSvg = !iconDestSvg;
  const btn = document.getElementById("iconDestToggle");
  if (btn) {
    btn.classList.toggle("active-svg", iconDestSvg);
    btn.querySelector(".dest-icon").textContent = iconDestSvg ? "🎨" : "📋";
    btn.title = iconDestSvg
      ? "Mode: Send to SVG Editor (click to switch to Clipboard)"
      : "Mode: Add to Clips (click to switch to SVG Editor)";
  }
};

// Convert emoji to real SVG vector paths via Twemoji CDN
async function fetchEmojiSvg(emojiText) {
  // Convert emoji to Twemoji codepoint format (e.g., "❤️" → "2764")
  const codepoints = [...emojiText]
    .map((c) => c.codePointAt(0).toString(16).toLowerCase())
    .filter((cp) => cp !== "fe0f" && cp !== "200d"); // Remove variation selector and ZWJ
  const twemojiCode = codepoints.join("-");

  // Try multiple CDN sources for better reliability
  const cdnUrls = [
    `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${twemojiCode}.svg`,
    `https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/${twemojiCode}.svg`,
    `https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/svg/${twemojiCode}.svg`,
  ];
  const url = cdnUrls[0];

  // Try each CDN until one works
  for (const tryUrl of cdnUrls) {
    try {
      const resp = await fetch(tryUrl);
      if (!resp.ok) continue;
      const svgText = await resp.text();
      if (svgText.includes("<svg")) return svgText;
    } catch (e) {
      console.warn("CDN fetch failed:", tryUrl, e.message);
    }
  }

  // Fallback: try single codepoint (for compound emojis)
  if (codepoints.length > 1) {
    const singleCode = codepoints[0];
    for (const baseUrl of [
      `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${singleCode}.svg`,
      `https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/${singleCode}.svg`,
    ]) {
      try {
        const resp = await fetch(baseUrl);
        if (resp.ok) {
          const svgText = await resp.text();
          if (svgText.includes("<svg")) return svgText;
        }
      } catch (_) {}
    }
  }

  console.warn("All Twemoji CDNs failed for", emojiText, twemojiCode);
  return null;
}

// Send SVG content to Smart SVG Editor with optional metadata
function sendToSvgEditor(svgContent, name, metadata) {
  openSmartSvgEditor({
    id: `clip-${Date.now()}`,
    name: name || "Imported",
    svg: svgContent,
    metadata: Object.assign(
      { source: "clipboard-manager", author: "SmDeltArt" },
      metadata || {},
    ),
  });
}

// ==========================================
// ICON FOLDER MANAGEMENT — Custom folders for vector icons
// ==========================================

const ICON_FOLDERS_KEY = "icon-custom-folders";

function getIconFolders() {
  const stored = localStorage.getItem(ICON_FOLDERS_KEY);
  return stored ? JSON.parse(stored) : [];
}

function saveIconFolders(folders) {
  localStorage.setItem(ICON_FOLDERS_KEY, JSON.stringify(folders));
}

let currentIconFolder = "all";

window.addIconFolder = function (preselectId) {
  // If an existing folder is targeted, just open the Sprite Manager on it.
  if (preselectId) {
    openIconFolderManager(preselectId);
    return;
  }

  // Otherwise create a new empty folder and route to the Sprite Manager,
  // which now owns folder name + emoji editing. Defaults are placeholders
  // — the user edits them inline in the manager header.
  const folders = getIconFolders();
  const baseName = "New Folder";
  let name = baseName;
  let n = 2;
  while (folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    name = `${baseName} ${n++}`;
  }
  const id = `folder-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 5)}`;
  const folder = { id, name, emoji: "📁", droppable: true };
  folders.push(folder);
  saveIconFolders(folders);
  if (typeof renderIconFolderTabs === "function") renderIconFolderTabs();
  // Open the sprite manager preselected to the new folder; the header
  // inputs land focused so the user immediately renames + sets emoji.
  openIconFolderManager(id);
  setTimeout(() => {
    const popup = document.getElementById("spriteManagerPopup");
    const nameInput = popup?.querySelector(".smgr-name");
    if (nameInput) {
      nameInput.focus();
      nameInput.select();
    }
  }, 50);
};

// Import a single SVG into a folder (used by manager + browse import).
async function _importSvgToFolder(folderId, name, svgText, tags = []) {
  if (!svgText || !svgText.includes("<svg")) return false;
  const customIcons = readCustomIconLibrary();
  customIcons.push({
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name || `icon-${Date.now()}`,
    source: "custom",
    folder: folderId,
    svg: svgText,
    tags: tags.length ? tags : [(name || "").toLowerCase()].filter(Boolean),
    metadata: {
      source: "folder-browse",
      importedAt: new Date().toISOString(),
    },
  });
  return persistCustomIconLibrary(customIcons, "folder import");
}

// Tiny IndexedDB wrapper to persist FileSystemDirectoryHandle per folder.
const idbFolderHandles = (() => {
  const DB = "smart-clipboard-folders";
  const STORE = "dirHandles";
  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function tx(mode) {
    const db = await open();
    return db.transaction(STORE, mode).objectStore(STORE);
  }
  return {
    async get(key) {
      try {
        const store = await tx("readonly");
        return await new Promise((res, rej) => {
          const r = store.get(key);
          r.onsuccess = () => res(r.result || null);
          r.onerror = () => rej(r.error);
        });
      } catch {
        return null;
      }
    },
    async set(key, val) {
      try {
        const store = await tx("readwrite");
        return await new Promise((res, rej) => {
          const r = store.put(val, key);
          r.onsuccess = () => res(true);
          r.onerror = () => rej(r.error);
        });
      } catch {
        return false;
      }
    },
    async delete(key) {
      try {
        const store = await tx("readwrite");
        return await new Promise((res) => {
          const r = store.delete(key);
          r.onsuccess = () => res(true);
          r.onerror = () => res(false);
        });
      } catch {
        return false;
      }
    },
  };
})();

const idbIconSvgPayloads = (() => {
  const DB = "smart-clipboard-icons";
  const STORE = "svgPayloads";
  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) {
          req.result.createObjectStore(STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function tx(mode) {
    const db = await open();
    return db.transaction(STORE, mode).objectStore(STORE);
  }
  return {
    async get(key) {
      try {
        const store = await tx("readonly");
        return await new Promise((res, rej) => {
          const r = store.get(key);
          r.onsuccess = () => res(r.result || null);
          r.onerror = () => rej(r.error);
        });
      } catch {
        return null;
      }
    },
    async set(key, value) {
      try {
        const store = await tx("readwrite");
        return await new Promise((res, rej) => {
          const r = store.put(value, key);
          r.onsuccess = () => res(true);
          r.onerror = () => rej(r.error);
        });
      } catch {
        return false;
      }
    },
    async delete(key) {
      try {
        const store = await tx("readwrite");
        return await new Promise((res) => {
          const r = store.delete(key);
          r.onsuccess = () => res(true);
          r.onerror = () => res(false);
        });
      } catch {
        return false;
      }
    },
  };
})();

// Walk a FS API directory handle and import all .svg files into folderId.
// Skips files whose basename already exists in this folder (so re-scan is idempotent).
async function _importFromDirHandle(folderId, dirHandle) {
  // Verify/Request permission for re-scan flows
  if (dirHandle.queryPermission) {
    let perm = await dirHandle.queryPermission({ mode: "read" });
    if (perm !== "granted")
      perm = await dirHandle.requestPermission({ mode: "read" });
    if (perm !== "granted") {
      showToast("Permission denied for that folder", "warning");
      return { count: 0 };
    }
  }
  const stored = localStorage.getItem("custom-icon-library");
  const existing = stored ? JSON.parse(stored) : [];
  const existingNames = new Set(
    existing
      .filter((ic) => ic.folder === folderId)
      .map((ic) => (ic.name || "").toLowerCase()),
  );

  let count = 0;
  let skipped = 0;
  for await (const entry of dirHandle.values()) {
    if (entry.kind !== "file") continue;
    if (!/\.svg$/i.test(entry.name)) continue;
    const baseName = entry.name.replace(/\.svg$/i, "");
    if (existingNames.has(baseName.toLowerCase())) {
      skipped++;
      continue;
    }
    const file = await entry.getFile();
    const text = await file.text();
    if (await _importSvgToFolder(folderId, baseName, text, [baseName])) {
      count++;
      existingNames.add(baseName.toLowerCase());
    }
  }
  if (count > 0) {
    showToast(
      `Imported ${count} SVG${count > 1 ? "s" : ""} from "${dirHandle.name}"${skipped ? ` (skipped ${skipped} existing)` : ""}`,
      "success",
    );
  } else if (skipped > 0) {
    showToast(`No new SVGs — ${skipped} already imported`, "info");
  } else {
    showToast("No SVG files found in that folder", "warning");
  }
  return { count, skipped };
}

// Re-scan the previously-linked directory for a folder. Returns true if a handle existed.
async function rescanFolderHandle(folderId) {
  const handle = await idbFolderHandles.get(folderId);
  if (!handle) {
    showToast("No linked directory yet — use Browse… first", "warning");
    return false;
  }
  await _importFromDirHandle(folderId, handle);
  renderIconFolderTabs();
  loadVectorIcons();
  return true;
}

// Add a remote SVG (or image) to a folder by URL. Resolves to true on success.
async function addIconLinkToFolder(folderId, url, suggestedName) {
  if (!url) return false;
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const ct = resp.headers.get("content-type") || "";
    let text = "";
    if (/svg|xml|text/i.test(ct) || /\.svg(\?|$)/i.test(url)) {
      text = await resp.text();
    } else {
      // Wrap raster image as <svg><image> so it slots into the same library
      const blob = await resp.blob();
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => rej(fr.error);
        fr.readAsDataURL(blob);
      });
      text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image href="${dataUrl}" width="24" height="24"/></svg>`;
    }
    if (!text.includes("<svg")) {
      showToast("URL did not return an SVG", "warning");
      return false;
    }
    const baseName =
      suggestedName ||
      decodeURIComponent(url.split("/").pop() || "icon").replace(
        /\.[a-z0-9]+(\?.*)?$/i,
        "",
      );
    const ok = await _importSvgToFolder(folderId, baseName, text, [
      baseName,
      "link",
    ]);
    if (ok) {
      showToast(`Linked "${baseName}"`, "success");
      renderIconFolderTabs();
      loadVectorIcons();
    }
    return ok;
  } catch (e) {
    console.error("addIconLinkToFolder:", e);
    showToast(`Could not fetch URL (${e?.message || "error"})`, "error");
    return false;
  }
}
window.addIconLinkToFolder = addIconLinkToFolder;
window.rescanFolderHandle = rescanFolderHandle;

// Browse a local folder (default hint: assets/icons/) and import every SVG into folderId.
// Persists the directory handle (FS API) for later re-scan.
async function browseLocalFolderToImport(folderId) {
  // Modern: File System Access API
  if (window.showDirectoryPicker) {
    try {
      const dirHandle = await window.showDirectoryPicker({
        id: "smart-clipboard-icons",
        mode: "read",
        startIn: "documents",
      });
      await idbFolderHandles.set(folderId, dirHandle);
      const result = await _importFromDirHandle(folderId, dirHandle);
      return { ...result, name: dirHandle.name };
    } catch (e) {
      if (e?.name !== "AbortError") {
        console.error("browseLocalFolderToImport (FS API) error:", e);
        showToast("Folder browse failed", "error");
      }
      return { count: 0 };
    }
  }

  // Fallback: <input type="file" webkitdirectory>
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.webkitdirectory = true;
    input.directory = true;
    input.accept = ".svg,image/svg+xml";
    input.style.display = "none";
    input.addEventListener("change", async () => {
      const files = Array.from(input.files || []).filter((f) =>
        /\.svg$/i.test(f.name),
      );
      let count = 0;
      let dirName = "";
      for (const f of files) {
        const text = await f.text();
        const baseName = f.name.replace(/\.svg$/i, "");
        if (!dirName && f.webkitRelativePath) {
          dirName = f.webkitRelativePath.split("/")[0] || "";
        }
        if (await _importSvgToFolder(folderId, baseName, text, [baseName]))
          count++;
      }
      if (count > 0) {
        showToast(
          `Imported ${count} SVG${count > 1 ? "s" : ""}${dirName ? ` from "${dirName}"` : ""}`,
          "success",
        );
      } else {
        showToast("No SVG files selected", "warning");
      }
      input.remove();
      resolve({ count, name: dirName });
    });
    document.body.appendChild(input);
    input.click();
  });
}

// Unified Sprite Manager — folder identity + selectable icons + bridges
// to Cloudinary, Smart SVG Editor, and metadata panel.
// Replaces the legacy Folder Manager popup (May 2026 redesign).
let activeIconFolderManager = null;
function openIconFolderManager(preselectId) {
  if (activeIconFolderManager) {
    activeIconFolderManager.remove();
    activeIconFolderManager = null;
  }
  if (typeof closeFolderPastePopup === "function") closeFolderPastePopup();

  // Resolve initial folder. Prefer the explicit preselect, then the
  // active tab, then the first user folder. Skip "all"/"custom"/"skeleton"
  // virtual buckets — Sprite Manager always edits a real folder.
  const folders = getIconFolders();
  const fallback = folders[0]?.id || "";
  let folderId = preselectId || "";
  if (!folderId) {
    const active = currentIconFolder;
    if (
      active &&
      active !== "all" &&
      active !== "custom" &&
      active !== "skeleton"
    ) {
      folderId = active;
    } else {
      folderId = fallback;
    }
  }
  if (!folderId) {
    showToast("Create a folder first (＋)", "info");
    return;
  }

  const popup = document.createElement("div");
  popup.className = "folder-paste-input";
  popup.id = "spriteManagerPopup";
  popup.dataset.folderId = folderId;
  popup.dataset.selection = "[]"; // JSON-encoded id allow-list

  const getSelection = () => {
    try {
      return new Set(JSON.parse(popup.dataset.selection || "[]"));
    } catch {
      return new Set();
    }
  };
  const setSelection = (set) => {
    popup.dataset.selection = JSON.stringify([...set]);
  };

  const slugify = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "icon";

  const hasMetadata = (icon) => {
    if (!icon) return false;
    if (icon.description && String(icon.description).trim()) return true;
    if (Array.isArray(icon.tags) && icon.tags.length > 0) return true;
    if (icon.metadata && Object.keys(icon.metadata).length > 0) return true;
    return false;
  };

  // Hydrate any IDB-stored SVG bodies back onto the icon objects so large
  // animated icons (e.g. svg.svg ~ 955 KB, kept in IndexedDB to avoid
  // localStorage quota) render thumbnails AND get included in the sprite.
  const hydrateIdbSvgs = async (icons) => {
    await Promise.all(
      icons.map(async (ic) => {
        if (
          (!ic.svg || !String(ic.svg).includes("<svg")) &&
          ic.svgRef === "idb" &&
          ic.id
        ) {
          try {
            const payload = await idbIconSvgPayloads.get(ic.id);
            if (payload && payload.includes("<svg")) ic.svg = payload;
          } catch {}
        }
      }),
    );
  };

  const render = async () => {
    const fid = popup.dataset.folderId;
    const meta = getIconFolders().find((f) => f.id === fid);
    if (!meta) {
      popup.remove();
      activeIconFolderManager = null;
      return;
    }
    const allIcons = JSON.parse(
      localStorage.getItem("custom-icon-library") || "[]",
    );
    // Folder-scoped first, then hydrate IDB payloads, then drop empties.
    const folderIcons = allIcons.filter((i) => i.folder === fid);
    await hydrateIdbSvgs(folderIcons);
    const icons = folderIcons.filter(
      (i) =>
        (i.svg && String(i.svg).includes("<svg")) ||
        (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    const selection = getSelection();
    // Drop ids no longer in the folder
    [...selection].forEach((id) => {
      if (!icons.some((ic) => ic.id === id)) selection.delete(id);
    });
    setSelection(selection);

    const thumbSize = +(localStorage.getItem("sprite-mgr.thumbSize") || 48);

    const cells =
      icons.length === 0
        ? '<div class="smgr-empty">Folder is empty — drop SVGs from the Icons grid or use ▾ More → Browse.</div>'
        : icons
            .map((ic) => {
              const safeName = (ic.name || "icon").replace(/"/g, "&quot;");
              const safeId = (ic.id || "").replace(/"/g, "&quot;");
              const cls =
                "smgr-cell" + (selection.has(ic.id) ? " selected" : "");
              return `
            <div class="${cls}" data-id="${safeId}" title="Click to ${selection.has(ic.id) ? "deselect" : "select"}">
              <div class="smgr-cell-thumb">
                ${ic.svg || ""}
              </div>
              <input type="text" class="smgr-cell-name" data-id="${safeId}" value="${safeName}" title="Rename icon (Enter / blur to commit)"/>
            </div>`;
            })
            .join("");

    const exportLabel =
      selection.size > 0 ? `📤 Export (${selection.size})` : "📤 Export";

    // Decide metadata badge: filled when *any* selected icon has metadata,
    // or when the only-icon-in-focus has metadata when nothing is selected.
    const focusIcon =
      selection.size === 1
        ? icons.find((ic) => ic.id === [...selection][0])
        : null;
    const metaActive =
      selection.size > 0
        ? [...selection].some((id) =>
            hasMetadata(icons.find((ic) => ic.id === id)),
          )
        : false;

    popup.innerHTML = `
      <div class="smgr-header">
        <input type="text" class="smgr-emoji" maxlength="4" value="${(meta.emoji || "📁").replace(/"/g, "&quot;")}" title="Folder icon"/>
        <input type="text" class="smgr-name" value="${meta.name.replace(/"/g, "&quot;")}" title="Folder name"/>
        <span class="smgr-thumb-inline" title="Thumbnail size">
          <input type="range" min="32" max="56" step="2" value="${thumbSize}" id="smgrThumbRange"/>
          <span class="smgr-thumb-bubble" id="smgrThumbValue">${thumbSize}px</span>
        </span>
        <span class="smgr-count">${selection.size} / ${icons.length}</span>
        <button class="smgr-close" title="Close">✕</button>
      </div>
      <div class="smgr-body">
        <div class="smgr-grid" style="--sprite-thumb-size:${thumbSize}px;">${cells}</div>
      </div>
      <div class="smgr-actions">
        <button class="smgr-action" data-action="export" title="Export folder or selection as sprite">${exportLabel}</button>
        <button class="smgr-action" data-action="json" title="Export manifest JSON (id, name, viewBox, tags)">{ } JSON</button>
        <button class="smgr-action" data-action="cloudinary" title="Upload to Cloudinary">☁ Cloudinary</button>
        <button class="smgr-action" data-action="editor" title="Open in Smart SVG Editor (selection populates the top thumb list)">✏ SVG Editor</button>
        <button class="smgr-action${metaActive ? " has-meta" : ""}" data-action="metadata" title="Open metadata panel for the focused icon">ⓘ Metadata</button>
      </div>
    `;

    wire();
  };

  const commitFolderMeta = () => {
    const fid = popup.dataset.folderId;
    const list = getIconFolders();
    const f = list.find((x) => x.id === fid);
    if (!f) return;
    const newName = popup.querySelector(".smgr-name")?.value.trim() || f.name;
    const newEmoji = popup.querySelector(".smgr-emoji")?.value.trim() || "📁";
    if (newName === f.name && newEmoji === f.emoji) return;
    const dup = list.find(
      (x) => x.id !== fid && x.name.toLowerCase() === newName.toLowerCase(),
    );
    if (dup) {
      showToast(`Folder "${newName}" already exists`, "warning");
      const input = popup.querySelector(".smgr-name");
      if (input) input.value = f.name;
      return;
    }
    f.name = newName;
    f.emoji = newEmoji;
    saveIconFolders(list);
    renderIconFolderTabs();
    showToast(`Updated ${newEmoji} ${newName}`, "success");
  };

  const renameIcon = (oldId, newName) => {
    const trimmed = String(newName || "").trim();
    if (!trimmed) return;
    const stored = JSON.parse(
      localStorage.getItem("custom-icon-library") || "[]",
    );
    const idx = stored.findIndex((ic) => ic.id === oldId);
    if (idx < 0) return;
    if (stored[idx].name === trimmed) return;
    const newSlug = slugify(trimmed);
    const fid = popup.dataset.folderId;
    // Avoid id collisions inside the same folder.
    const collision = stored.some(
      (ic) => ic.folder === fid && ic.id !== oldId && ic.id === newSlug,
    );
    const finalId = collision
      ? `${newSlug}-${Date.now().toString(36)}`
      : newSlug;
    stored[idx].name = trimmed;
    if (finalId !== oldId) stored[idx].id = finalId;
    localStorage.setItem("custom-icon-library", JSON.stringify(stored));
    // Update selection set if the id changed
    if (finalId !== oldId) {
      const sel = getSelection();
      if (sel.has(oldId)) {
        sel.delete(oldId);
        sel.add(finalId);
        setSelection(sel);
      }
    }
    if (typeof loadVectorIcons === "function") loadVectorIcons();
    // Notify the SVG editor's top thumb list (if open) so renames stay in sync.
    try {
      window.parent?.postMessage(
        {
          type: "smart-widget",
          action: "icon-renamed",
          data: { folder: fid, oldId, newId: finalId, name: trimmed },
        },
        "*",
      );
    } catch {}
    showToast(`Renamed to "${trimmed}"`, "success");
  };

  const wire = () => {
    popup.querySelector(".smgr-close").addEventListener("click", () => {
      popup.remove();
      activeIconFolderManager = null;
    });

    // Folder name + emoji auto-save
    ["smgr-name", "smgr-emoji"].forEach((cls) => {
      const el = popup.querySelector("." + cls);
      if (!el) return;
      el.addEventListener("blur", commitFolderMeta);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitFolderMeta();
          el.blur();
        }
      });
    });

    // Thumb-size slider
    const range = popup.querySelector("#smgrThumbRange");
    const value = popup.querySelector("#smgrThumbValue");
    const grid = popup.querySelector(".smgr-grid");
    range?.addEventListener("input", (e) => {
      const v = e.target.value;
      grid.style.setProperty("--sprite-thumb-size", v + "px");
      value.textContent = v + "px";
      try {
        localStorage.setItem("sprite-mgr.thumbSize", v);
      } catch {}
    });

    // Cell click toggles selection (whole-cell click target; the rename
    // input swallows clicks via stopPropagation below to keep typing).
    popup.querySelectorAll(".smgr-cell").forEach((cell) => {
      cell.addEventListener("click", (e) => {
        if (e.target.classList.contains("smgr-cell-name")) return;
        const id = cell.dataset.id;
        const sel = getSelection();
        const willSelect = !sel.has(id);
        if (willSelect) sel.add(id);
        else sel.delete(id);
        setSelection(sel);
        cell.classList.toggle("selected", willSelect);
        const counter = popup.querySelector(".smgr-count");
        if (counter) {
          const total = popup.querySelectorAll(".smgr-cell").length;
          counter.textContent = `${sel.size} / ${total}`;
        }
        const exportBtn = popup.querySelector('[data-action="export"]');
        if (exportBtn) {
          exportBtn.textContent =
            sel.size > 0 ? `📤 Export (${sel.size})` : "📤 Export";
        }
      });
    });

    // Inline icon-name editing
    popup.querySelectorAll(".smgr-cell-name").forEach((input) => {
      const commit = () => renameIcon(input.dataset.id, input.value);
      input.addEventListener("click", (e) => e.stopPropagation());
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
          input.blur();
        } else if (e.key === "Escape") {
          input.blur();
        }
      });
    });

    // Action row
    popup.querySelectorAll(".smgr-action").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        const fid = popup.dataset.folderId;
        const sel = [...getSelection()];
        switch (action) {
          case "export":
            exportSpriteFile({
              folderId: fid,
              iconIds: sel.length ? sel : null,
            });
            break;
          case "json":
            exportSpriteManifestJson({
              folderId: fid,
              iconIds: sel.length ? sel : null,
            });
            break;
          case "cloudinary": {
            // uploadSpriteToCloudinary reads getActiveIconFolder() which uses
            // currentIconFolder; swap it for the duration of the upload.
            const prev = currentIconFolder;
            currentIconFolder = fid;
            // If a manifest JSON was just exported, open Cloudinary upload panel
            // so the user can rename & choose folder immediately after upload.
            const openUpload = window._smgrLastJsonExported === true;
            Promise.resolve(uploadSpriteToCloudinary())
              .then(() => {
                if (openUpload) {
                  window._smgrLastJsonExported = false;
                  SmartNav.navigateTo("cloudinary-manager.html?tab=upload");
                }
              })
              .finally(() => {
                currentIconFolder = prev;
              });
            break;
          }
          case "editor":
            openSpriteInSvgEditor({ folderId: fid, iconIds: sel });
            break;
          case "metadata":
            openMetadataPanel({ folderId: fid, iconIds: sel });
            break;
        }
      });
    });

    // Keyboard shortcuts: Ctrl+A = select all, Esc = clear/close.
    // Attached to document so they fire even when nothing inside is focused;
    // the listener self-removes when the popup is gone.
    const onKey = (e) => {
      if (!document.body.contains(popup)) {
        document.removeEventListener("keydown", onKey);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "a" || e.key === "A")) {
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        const all = [...popup.querySelectorAll(".smgr-cell")].map(
          (c) => c.dataset.id,
        );
        setSelection(new Set(all));
        render();
      } else if (e.key === "Escape") {
        if (getSelection().size > 0) {
          setSelection(new Set());
          render();
        } else {
          popup.remove();
          activeIconFolderManager = null;
          document.removeEventListener("keydown", onKey);
        }
      }
    };
    // Re-bind on every render but de-dupe via dataset flag.
    if (!popup.dataset.keysBound) {
      popup.dataset.keysBound = "1";
      document.addEventListener("keydown", onKey);
    }
  };

  // Position: anchor near the trigger but clamp inside the viewport so the
  // action row never overflows the bottom of the screen.
  const trigger = document.getElementById("addIconFolderBtn");
  const rect = trigger?.getBoundingClientRect();
  popup.style.position = "fixed";
  document.body.appendChild(popup);
  activeIconFolderManager = popup;
  // render() is async (it hydrates IDB-stored SVG bodies before painting);
  // wait for the first paint before measuring so the clamp uses the real
  // popup height instead of the empty placeholder size.
  Promise.resolve(render()).then(() => requestAnimationFrame(clampToViewport));

  function clampToViewport() {
    const popRect = popup.getBoundingClientRect();
    const margin = 12;
    let top = rect ? rect.bottom + 8 : margin;
    let left = rect ? rect.left : (window.innerWidth - popRect.width) / 2;
    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - popRect.height - margin),
    );
    left = Math.max(
      margin,
      Math.min(left, window.innerWidth - popRect.width - margin),
    );
    popup.style.top = top + "px";
    popup.style.left = left + "px";
  }

  // Close on outside click
  setTimeout(() => {
    const onDoc = (e) => {
      if (!popup.contains(e.target) && e.target?.id !== "addIconFolderBtn") {
        popup.remove();
        activeIconFolderManager = null;
        document.removeEventListener("click", onDoc);
      }
    };
    document.addEventListener("click", onDoc);
  }, 100);
}
window.openIconFolderManager = openIconFolderManager;

// ── Bridges to Smart SVG Editor (sprite + metadata) ───────────────────
// Both bridges defer to the canonical `window.openSmartSvgEditor(icons[])`
// already used by the Icons grid multi-select toggle. That helper writes
// `sessionStorage["pendingSvgEditorIcons"]` and same-frame-navigates via
// SmartNav, which the editor's boot code already understands.
function _resolveIconsForEditor(folderId, iconIds = []) {
  const all = JSON.parse(localStorage.getItem("custom-icon-library") || "[]");
  const inFolder = folderId ? all.filter((ic) => ic.folder === folderId) : all;
  const picked = iconIds.length
    ? iconIds.map((id) => inFolder.find((ic) => ic.id === id)).filter(Boolean)
    : inFolder;
  return picked
    .map((ic) => {
      let svg = ic.svg || "";
      if (!svg && ic.dataUrl && ic.dataUrl.includes("image/svg")) {
        try {
          svg = atob(ic.dataUrl.split(",")[1]);
        } catch {}
      }
      if (!svg) return null;
      return {
        id: ic.id,
        name: ic.name || "icon",
        svg,
        folder: ic.folder || folderId || "custom",
        tags: ic.tags || [],
        description: ic.description || "",
        metadata: ic.metadata || null,
      };
    })
    .filter(Boolean);
}

function openSpriteInSvgEditor({ folderId, iconIds = [] } = {}) {
  const icons = _resolveIconsForEditor(folderId, iconIds);
  if (icons.length === 0) {
    showToast("Folder has no SVG icons to open", "warning");
    return;
  }
  if (typeof window.openSmartSvgEditor === "function") {
    window.openSmartSvgEditor(icons);
    return;
  }
  // Fallback (shouldn't happen — openSmartSvgEditor is defined later in this file)
  try {
    sessionStorage.setItem("pendingSvgEditorIcons", JSON.stringify(icons));
  } catch {}
  openClipboardApp("svg");
}
window.openSpriteInSvgEditor = openSpriteInSvgEditor;

function openMetadataPanel({ folderId, iconIds = [] } = {}) {
  if (iconIds.length === 0) {
    showToast("Select one icon first", "warning");
    return;
  }
  const icons = _resolveIconsForEditor(folderId, iconIds);
  if (icons.length === 0) {
    showToast("Selected icon could not be resolved", "error");
    return;
  }
  // Mark intent to open the metadata panel — the editor checks this flag
  // on boot and auto-expands the metadata section for the active icon.
  try {
    sessionStorage.setItem("pendingSvgEditorPanel", "metadata");
  } catch {}
  if (typeof window.openSmartSvgEditor === "function") {
    window.openSmartSvgEditor(icons);
    return;
  }
  try {
    sessionStorage.setItem("pendingSvgEditorIcons", JSON.stringify(icons));
  } catch {}
  openClipboardApp("svg");
}
window.openMetadataPanel = openMetadataPanel;

function removeIconFolder(folderId) {
  if (!confirm("Delete this folder? Icons in it will move to Custom.")) return;
  let folders = getIconFolders();
  folders = folders.filter((f) => f.id !== folderId);
  saveIconFolders(folders);
  // Move icons from deleted folder to custom
  const stored = localStorage.getItem("custom-icon-library");
  if (stored) {
    const icons = JSON.parse(stored);
    icons.forEach((icon) => {
      if (icon.folder === folderId) icon.folder = "custom";
    });
    localStorage.setItem("custom-icon-library", JSON.stringify(icons));
  }
  if (currentIconFolder === folderId) {
    currentIconFolder = "all";
  }
  renderIconFolderTabs();
  loadVectorIcons();
}

function renderIconFolderTabs() {
  const container = document.getElementById("iconFolderTabs");
  if (!container) return;
  const folders = getIconFolders();

  container.innerHTML = "";

  // Built-in folders
  const builtIn = [
    { id: "all", name: "All", emoji: "📋", droppable: false },
    { id: "skeleton", name: "Skeleton", emoji: "🦴", droppable: false },
    { id: "custom", name: "Custom", emoji: "✏️", droppable: true },
  ];

  const createFolderBtn = (f, isCustom = false) => {
    const btn = document.createElement("button");
    btn.className =
      "icon-folder-btn" + (currentIconFolder === f.id ? " active" : "");
    btn.dataset.folder = f.id;
    btn.title = f.droppable !== false ? `${f.name} (drop icons here)` : f.name;

    // Build folder button content - edit button only for custom folders
    if (isCustom) {
      btn.innerHTML = `${f.emoji} ${f.name} <span class="folder-action" onclick="event.stopPropagation(); openIconFolderManager('${f.id}')" title="Manage folder (rename, browse, sprite…)">✎</span><span class="folder-delete" onclick="event.stopPropagation(); removeIconFolder('${f.id}')">×</span>`;
    } else {
      btn.innerHTML = `${f.emoji} ${f.name}`;
    }
    btn.onclick = () => selectIconFolder(f.id);

    // Make droppable folders accept dragged icons
    if (f.droppable !== false) {
      btn.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add("drag-over");
      });
      btn.addEventListener("dragleave", (e) => {
        e.preventDefault();
        btn.classList.remove("drag-over");
      });
      btn.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.remove("drag-over");
        handleIconDropOnFolder(e, f.id);
      });
    }

    return btn;
  };

  builtIn.forEach((f) => {
    container.appendChild(createFolderBtn(f, false));
  });

  // Custom folders (all droppable)
  folders.forEach((f) => {
    f.droppable = true;
    container.appendChild(createFolderBtn(f, true));
  });

  // Add button
  const addBtn = document.createElement("button");
  addBtn.className = "add-folder-btn";
  addBtn.id = "addIconFolderBtn";
  addBtn.title = "New Folder";
  addBtn.textContent = "＋";
  // Wrap in lambda — passing the function directly makes the click event
  // become `preselectId`, which is truthy and bypasses the create branch.
  addBtn.onclick = (e) => {
    e.stopPropagation();
    window.addIconFolder();
  };
  container.appendChild(addBtn);
}

function selectIconFolder(folderId) {
  currentIconFolder = folderId;

  // Sync the source select dropdown with folder
  const sourceSelect = document.getElementById("iconSourceSelect");
  if (sourceSelect) {
    if (folderId === "all") sourceSelect.value = "all";
    else if (folderId === "skeleton") sourceSelect.value = "skeleton";
    else if (folderId === "custom") sourceSelect.value = "custom";
    else sourceSelect.value = "custom"; // custom folders show custom-source icons in that folder
  }

  renderIconFolderTabs();
  loadVectorIcons();
}

// Open folder paste input popup
let activeFolderPastePopup = null;
window.openFolderPasteInput = function (folderId, triggerEl) {
  // Close any existing popup
  if (activeFolderPastePopup) {
    activeFolderPastePopup.remove();
    activeFolderPastePopup = null;
  }

  // Get folder info
  const folders = getIconFolders();
  const folder = folders.find((f) => f.id === folderId) || {
    id: folderId,
    name: folderId === "custom" ? "Custom" : folderId,
  };
  const isBuiltIn = ["all", "skeleton", "custom"].includes(folderId);

  // Create popup
  const popup = document.createElement("div");
  popup.className = "folder-paste-input";
  popup.innerHTML = `
        <h4>📁 ${folder.emoji || "📁"} ${folder.name}</h4>
        <textarea id="folderSvgPaste" placeholder="Paste SVG code here... or click 'Paste from Clipboard' below"></textarea>
        <div class="paste-actions">
            <input type="text" id="folderIconName" placeholder="Icon name (optional)">
            <input type="text" id="folderIconTags" placeholder="Tags (comma-separated)">
        </div>
        <div class="paste-actions" style="margin-top: 6px;">
            <button onclick="pasteFromClipboardToFolder('${folderId}')" title="Read clipboard and paste">📋 Paste</button>
            <button onclick="addSvgToFolder('${folderId}')" style="background: #10b981;">➕ Add SVG</button>
            ${!isBuiltIn ? `<button onclick="editFolderProperties('${folderId}')" style="background: #6366f1;">✏️ Edit</button>` : ""}
            <button onclick="closeFolderPastePopup()" style="background: rgba(255,255,255,0.1);">✕</button>
        </div>
    `;

  // Position near trigger element
  const rect = triggerEl.getBoundingClientRect();
  popup.style.top = rect.bottom + 8 + "px";
  popup.style.left = Math.min(rect.left, window.innerWidth - 300) + "px";

  document.body.appendChild(popup);
  activeFolderPastePopup = popup;

  // Focus textarea
  setTimeout(() => popup.querySelector("textarea").focus(), 50);

  // Close on outside click
  setTimeout(() => {
    document.addEventListener("click", closeFolderPasteOnOutside);
  }, 100);
};

function closeFolderPasteOnOutside(e) {
  if (
    activeFolderPastePopup &&
    !activeFolderPastePopup.contains(e.target) &&
    !e.target.closest(".folder-paste")
  ) {
    closeFolderPastePopup();
  }
}

window.closeFolderPastePopup = function () {
  if (activeFolderPastePopup) {
    activeFolderPastePopup.remove();
    activeFolderPastePopup = null;
  }
  document.removeEventListener("click", closeFolderPasteOnOutside);
};

// Paste from clipboard to folder
window.pasteFromClipboardToFolder = async function (folderId) {
  try {
    const text = await navigator.clipboard.readText();
    if (text && text.includes("<svg")) {
      document.getElementById("folderSvgPaste").value = text;
      showToast("SVG pasted from clipboard", "success");
    } else {
      showToast("No SVG found in clipboard", "warning");
    }
  } catch (e) {
    showToast("Clipboard access denied", "error");
  }
};

// Add SVG to folder from paste input
window.addSvgToFolder = function (folderId) {
  const svgContent = document.getElementById("folderSvgPaste")?.value?.trim();
  const iconName =
    document.getElementById("folderIconName")?.value?.trim() ||
    `icon-${Date.now()}`;
  const iconTags =
    document
      .getElementById("folderIconTags")
      ?.value?.split(",")
      .map((t) => t.trim())
      .filter(Boolean) || [];

  if (!svgContent || !svgContent.includes("<svg")) {
    showToast("Please paste valid SVG code", "warning");
    return;
  }

  // Add to custom icon library
  const stored = localStorage.getItem("custom-icon-library");
  const customIcons = stored ? JSON.parse(stored) : [];

  const newIcon = {
    id: `paste-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    name: iconName,
    source: "paste",
    folder: folderId,
    svg: svgContent,
    tags: iconTags.length ? iconTags : [iconName.toLowerCase()],
    metadata: {
      source: "folder-paste",
      author: "SmDeltArt",
      pastedAt: new Date().toISOString(),
    },
  };

  customIcons.push(newIcon);
  localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));

  // Clear inputs and close
  closeFolderPastePopup();

  // Navigate to folder and refresh
  selectIconFolder(folderId);
  showToast(`Added "${iconName}" to folder`, "success");
};

// Edit folder properties (name, emoji)
window.editFolderProperties = function (folderId) {
  closeFolderPastePopup();

  const folders = getIconFolders();
  const folder = folders.find((f) => f.id === folderId);
  if (!folder) return;

  const newName = prompt("Folder name:", folder.name);
  if (newName === null) return;

  const newEmoji = prompt("Folder emoji:", folder.emoji || "📁");
  if (newEmoji === null) return;

  folder.name = newName.trim() || folder.name;
  folder.emoji = newEmoji.trim() || "📁";
  saveIconFolders(folders);
  renderIconFolderTabs();
  showToast(`Folder updated: ${folder.emoji} ${folder.name}`, "success");
};

// Handle dragged icons dropped onto folder tabs
function handleIconDropOnFolder(e, folderId) {
  let iconIds = [];

  // Try getting icon IDs from dataTransfer
  const dragData = e.dataTransfer?.getData("text/plain");
  if (dragData) {
    try {
      const parsed = JSON.parse(dragData);
      iconIds = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Single ID as plain text
      if (
        dragData.startsWith("custom-") ||
        dragData.startsWith("ai-") ||
        dragData.startsWith("clip-")
      ) {
        iconIds = [dragData];
      }
    }
  }

  // Also check for any selected icons in the grid
  const selectedItems = document.querySelectorAll(".vector-icon-item.selected");
  selectedItems.forEach((item) => {
    const id = item.dataset.id;
    if (id && !iconIds.includes(id)) {
      iconIds.push(id);
    }
  });

  if (iconIds.length === 0) {
    showToast("No icons to move", "warning");
    return;
  }

  // Move icons to target folder
  const stored = localStorage.getItem("custom-icon-library");
  if (!stored) {
    showToast("No custom icons found", "warning");
    return;
  }

  const icons = JSON.parse(stored);
  let movedCount = 0;

  icons.forEach((icon) => {
    if (iconIds.includes(icon.id)) {
      icon.folder = folderId;
      movedCount++;
    }
  });

  if (movedCount > 0) {
    localStorage.setItem("custom-icon-library", JSON.stringify(icons));

    // Clear selection
    selectedItems.forEach((item) => item.classList.remove("selected"));

    // Refresh view
    loadVectorIcons();
    showToast(`Moved ${movedCount} icon(s) to folder`, "success");
  } else {
    showToast("Could not move icons (only custom icons can be moved)", "info");
  }
}

// ==========================================
// EMOJI TO SVG VECTORIZATION
// ==========================================

// Quick batch vectorize from mini input field
async function vectorizeBatchEmojis() {
  const input = document.getElementById("emojiBatchPaste");
  if (!input || !input.value.trim()) {
    showToast("Click emojis or paste some here! 😀🎉🚀", "info");
    return;
  }

  const emojis = parseEmojiInput(input.value);
  if (emojis.length === 0) {
    showToast("No valid emojis found", "warning");
    return;
  }

  // Use currently selected folder tab, or create emoji2svg if none selected
  const activeFolder = getActiveIconFolder();
  let targetFolder = "emoji2svg";

  if (activeFolder && activeFolder !== "all" && activeFolder !== "skeleton") {
    targetFolder = activeFolder;
  } else {
    // Create Emoji2svg folder if needed
    let folders = getIconFolders();
    if (!folders.find((f) => f.id === "emoji2svg")) {
      folders.push({ id: "emoji2svg", name: "Emoji2svg", emoji: "🎨" });
      saveIconFolders(folders);
      renderIconFolderTabs();
    }
  }

  // Get folder display name
  const folders = getIconFolders();
  const folderObj = folders.find((f) => f.id === targetFolder);
  const folderName = folderObj ? folderObj.name : targetFolder;

  showToast(
    `🎨 Vectorizing ${emojis.length} emoji(s) to ${folderName}...`,
    "info",
  );

  const results = [];
  for (const emoji of emojis) {
    try {
      const svgContent = await fetchEmojiSvg(emoji);
      if (svgContent) {
        results.push({
          emoji,
          name: getEmojiName(emoji) || emoji,
          svg: svgContent,
        });
      }
    } catch (e) {
      console.warn(`Failed to vectorize ${emoji}:`, e);
    }
    await new Promise((r) => setTimeout(r, 30));
  }

  if (results.length === 0) {
    showToast("No emojis could be converted", "error");
    return;
  }

  // Save to selected Icons folder
  const stored = localStorage.getItem("custom-icon-library");
  const customIcons = stored ? JSON.parse(stored) : [];

  results.forEach((r) => {
    customIcons.push({
      id: `emoji-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: r.name,
      source: "emoji",
      folder: targetFolder,
      svg: r.svg,
      tags: ["emoji", "twemoji", r.name.toLowerCase()],
      metadata: {
        source: "Twemoji (Twitter Emoji)",
        originalEmoji: r.emoji,
        emojiCodePoint: [...r.emoji]
          .map((c) => c.codePointAt(0).toString(16))
          .join("-"),
        vectorizedAt: new Date().toISOString(),
      },
    });
  });

  localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));

  // Also add each SVG to Clips section
  const timestamp = new Date().toISOString();
  results.forEach((r) => {
    const dataUrl =
      "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(r.svg)));
    const newClip = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 4),
      content: dataUrl,
      type: "image",
      imageType: "image/svg+xml",
      timestamp,
      name: `${r.name}.svg`,
      folder: "emoji2svg",
    };
    clips.unshift(newClip);
  });
  saveClips();
  renderClips();

  // Copy first SVG to clipboard
  if (results.length === 1) {
    try {
      await navigator.clipboard.writeText(results[0].svg);
    } catch (e) {
      console.warn("Clipboard copy failed:", e);
    }
  }

  // Clear input and refresh
  input.value = "";

  // Switch to target folder to show results
  if (typeof selectIconFolder === "function") {
    selectIconFolder(targetFolder);
  } else {
    loadVectorIcons();
    renderIconFolderTabs();
  }

  showToast(`✅ Added ${results.length} SVG(s) to Icons + Clips`, "success");
}

// Parse emoji input - handles various separators
function parseEmojiInput(input) {
  // Split by newlines, commas, spaces, tabs
  const parts = input
    .split(/[\n\r,\t\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Extract actual emojis using regex (Unicode emoji pattern)
  const emojiRegex = /(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F?)/gu;
  const emojis = [];

  parts.forEach((part) => {
    const matches = part.match(emojiRegex);
    if (matches) {
      matches.forEach((emoji) => {
        if (!emojis.includes(emoji)) {
          emojis.push(emoji);
        }
      });
    }
  });

  return emojis;
}

// Get emoji name from stored database or generate one
function getEmojiName(emoji) {
  // Check if we have emoji database loaded
  if (allEmojisFlat && allEmojisFlat.length > 0) {
    const found = allEmojisFlat.find((e) => e.text === emoji);
    if (found && found.name) return found.name;
  }

  // Fallback: use Unicode name via codepoints
  const codepoints = [...emoji]
    .map((c) => c.codePointAt(0).toString(16).toUpperCase())
    .join("-");
  return `Emoji ${codepoints}`;
}

// Export all custom icons as a single {foldername}.svg file (uses active folder tab)
async function exportSpriteFile(opts = {}) {
  const {
    folderId: optFolderId = null,
    iconIds: optIconIds = null,
    output = "download",
  } = opts;

  const customIcons = JSON.parse(
    localStorage.getItem("custom-icon-library") || "[]",
  );
  const skeletonIcons = JSON.parse(
    localStorage.getItem("skeleton-icon-library") || "[]",
  );

  // Folder scope: explicit option > active folder tab.
  const activeFolder = optFolderId || getActiveIconFolder();

  // Hydrate IDB-stored bodies for any candidate icon BEFORE filtering on
  // hasSvg. Without this, oversized animated SVGs (svg.svg ≈ 955 KB,
  // moved to IndexedDB on QuotaExceededError) silently disappear from the
  // generated sprite even though they show up in the clipboard grid.
  const hydrate = async (list) => {
    await Promise.all(
      list.map(async (i) => {
        if (
          (!i.svg || !String(i.svg).includes("<svg")) &&
          i.svgRef === "idb" &&
          i.id
        ) {
          try {
            const payload = await idbIconSvgPayloads.get(i.id);
            if (payload && payload.includes("<svg")) i.svg = payload;
          } catch {}
        }
      }),
    );
  };

  // Filter icons by active folder
  let allIcons = [];
  let spriteName = "icons";

  if (activeFolder === "skeleton") {
    await hydrate(skeletonIcons);
    allIcons = skeletonIcons.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    spriteName = "skeleton";
  } else if (activeFolder === "all" || activeFolder === "custom") {
    await hydrate(customIcons);
    // Use custom icons only for 'all' or 'custom'
    allIcons = customIcons.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    spriteName = activeFolder === "all" ? "icons" : "custom";
  } else if (activeFolder && activeFolder !== "all") {
    // Specific custom folder selected
    const folderScoped = customIcons.filter((i) => i.folder === activeFolder);
    await hydrate(folderScoped);
    allIcons = folderScoped.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    // Use folder display name (e.g. "widgets") rather than the raw id
    // ("folder-1234567890") so the exported filename matches the tab label.
    const folderMeta = (
      typeof getIconFolders === "function" ? getIconFolders() : []
    ).find((f) => f.id === activeFolder);
    spriteName = folderMeta?.name || activeFolder;
  }

  // Optional id allow-list (selection export = "nested" sprite)
  if (Array.isArray(optIconIds) && optIconIds.length > 0) {
    const allow = new Set(optIconIds);
    allIcons = allIcons.filter((ic) => allow.has(ic.id));
    spriteName = `${spriteName}-selection-${allIcons.length}`;
  }

  if (allIcons.length === 0) {
    showToast(`No SVG icons in '${spriteName}' folder`, "info");
    return;
  }

  const cleanName =
    spriteName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "icons";

  // Build sprite SVG with symbols
  let symbols = "";
  const manifestIcons = [];

  allIcons.forEach((icon, i) => {
    let svgContent = icon.svg || "";
    if (!svgContent && icon.dataUrl && icon.dataUrl.includes("image/svg")) {
      try {
        svgContent = atob(icon.dataUrl.split(",")[1]);
      } catch {
        return;
      }
    }
    if (!svgContent) return;

    // Extract viewBox from SVG
    const viewBoxMatch = svgContent.match(/viewBox=["']([^"']+)["']/);
    const viewBox = viewBoxMatch ? viewBoxMatch[1] : "0 0 24 24";

    // Extract inner content (paths, circles, etc)
    const innerMatch = svgContent.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    const innerContent = innerMatch ? innerMatch[1] : "";

    // Generate clean ID from name
    const cleanId = (icon.name || `icon-${i}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    symbols += `
  <symbol id="${cleanId}" viewBox="${viewBox}">
    ${innerContent.trim()}
  </symbol>`;

    manifestIcons.push({
      id: cleanId,
      name: icon.name || `Icon ${i + 1}`,
      viewBox: viewBox,
      tags: icon.tags || [],
      folder: icon.folder || "custom",
    });
  });

  // Build manifest for embedding
  const manifest = {
    version: "1.0.0",
    sprite: `${cleanName}.svg`,
    generated: new Date().toISOString(),
    count: manifestIcons.length,
    icons: manifestIcons,
  };

  // Create displayable SVG with grid thumbnail
  const gridCols = Math.min(Math.ceil(Math.sqrt(allIcons.length)), 6);
  const gridRows = Math.ceil(allIcons.length / gridCols);
  const cellSize = 24;
  const padding = 2;
  const totalWidth = gridCols * cellSize;
  const totalHeight = gridRows * cellSize;

  let useElements = "";
  manifestIcons.forEach((icon, i) => {
    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    useElements += `\n    <use href="#${icon.id}" x="${col * cellSize + padding}" y="${row * cellSize + padding}" width="${cellSize - padding * 2}" height="${cellSize - padding * 2}"/>`;
  });

  // Visible SVG+XML with symbols + grid preview (shows file thumbnail)
  // Use HTML comment for manifest (compatible with Cloudinary image upload)
  const manifestJson = JSON.stringify(manifest);
  // Sprite-wide hover/active defaults (Option A from SPRITE_USAGE.md §7).
  // These rules only apply when the consumer uses **same-document** <use>
  // injection (sprite injected into <svg id="spriteHost">). External
  // <use href="file.svg#id"> strips inner <style>, so external consumers
  // should fall back to a sidecar JSON or per-page CSS.
  // Per-symbol opt-out: add data-no-default-state="1" on the <symbol> to
  // disable these defaults for one icon (e.g. one that ships its own SMIL
  // hover/active in smde-state).
  const defaultStateStyle = `\n    <style>\n      /* SmDeltArt sprite-wide hover/active defaults. Override per consumer. */\n      svg[data-spritehost] use:hover,\n      svg[data-spritehost] symbol:not([data-no-default-state]):hover,\n      symbol:not([data-no-default-state]):hover,\n      use:hover { filter: drop-shadow(0 0 4px rgba(99, 102, 241, 0.55)); transition: filter .15s ease-out; }\n      symbol:not([data-no-default-state]):active,\n      use:active { transform: scale(0.94); transform-origin: center; transform-box: fill-box; transition: transform .1s ease-out; }\n    </style>`;
  const spriteContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}">
  <!-- SmΔrt Icon Sprite: ${cleanName}.svg - ${manifestIcons.length} icons -->
  <!-- Usage: <svg><use href="${cleanName}.svg#icon-name"/></svg> -->
  <!-- MANIFEST:${manifestJson} -->${defaultStateStyle}
  <defs>${symbols}
  </defs>
  <rect width="100%" height="100%" fill="#1a1d2e"/>
  ${useElements}
</svg>`;

  // Download single {foldername}.svg with embedded manifest
  const blob = new Blob([spriteContent], { type: "image/svg+xml" });

  if (output === "blob") {
    return { blob, manifest, content: spriteContent, name: cleanName };
  }
  if (output === "clipboard") {
    try {
      navigator.clipboard.writeText(spriteContent);
      showToast(
        `Copied ${manifestIcons.length}-icon sprite (${cleanName}) to clipboard`,
        "success",
      );
    } catch {
      showToast("Clipboard write blocked — falling back to download", "info");
    }
    broadcastSpriteUpdate({
      folder: activeFolder,
      version: manifest.generated,
      spriteUrl: `${cleanName}.svg`,
    });
    return { manifest, content: spriteContent, name: cleanName };
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${cleanName}.svg`;
  a.click();
  URL.revokeObjectURL(url);

  showToast(
    `Exported ${manifestIcons.length} icons as ${cleanName}.svg (svg+xml with manifest)`,
    "success",
  );

  broadcastSpriteUpdate({
    folder: activeFolder,
    version: manifest.generated,
    spriteUrl: `${cleanName}.svg`,
  });

  return { manifest, content: spriteContent, name: cleanName };
}

// ── Sprite-update broadcast ────────────────────────────────────────────
// Notifies all open widgets/tabs that a sprite has been exported,
// uploaded, or had an icon renamed so they can re-render <use href=...>.
function broadcastSpriteUpdate(detail = {}) {
  const payload = {
    type: "sprite-updated",
    ts: Date.now(),
    ...detail,
  };
  try {
    if (typeof BroadcastChannel === "function") {
      const ch = new BroadcastChannel("smart-sprite");
      ch.postMessage(payload);
      ch.close();
    }
  } catch {}
  try {
    // localStorage fallback for browsers/contexts without BroadcastChannel
    localStorage.setItem("smart-sprite-tick", JSON.stringify(payload));
  } catch {}
  try {
    window.parent?.postMessage(
      { type: "smart-sprite", action: "sprite-updated", data: payload },
      "*",
    );
  } catch {}
}
window.broadcastSpriteUpdate = broadcastSpriteUpdate;

// Upload sprite to Cloudinary - uses signed upload with API credentials
async function uploadSpriteToCloudinary() {
  const customIcons = JSON.parse(
    localStorage.getItem("custom-icon-library") || "[]",
  );
  const skeletonIcons = JSON.parse(
    localStorage.getItem("skeleton-icon-library") || "[]",
  );

  // Get active folder tab
  const activeFolder = getActiveIconFolder();

  // Filter icons by active folder
  let allIcons = [];
  let spriteName = "icons";

  if (activeFolder === "skeleton") {
    allIcons = skeletonIcons.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    spriteName = "skeleton";
  } else if (activeFolder === "all" || activeFolder === "custom") {
    // Use custom icons only for 'all' or 'custom'
    allIcons = customIcons.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    spriteName = activeFolder === "all" ? "icons" : "custom";
  } else if (activeFolder && activeFolder !== "all") {
    // Specific custom folder selected
    allIcons = customIcons.filter((i) => {
      const hasSvg = i.svg || (i.dataUrl && i.dataUrl.includes("image/svg"));
      return hasSvg && i.folder === activeFolder;
    });
    spriteName = activeFolder;
  }

  if (allIcons.length === 0) {
    showToast(`No SVG icons in '${spriteName}' folder`, "info");
    return;
  }

  const cleanName =
    spriteName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "icons";

  // Build manifest for embedding
  const manifestIcons = [];

  // Build sprite SVG with symbols
  let symbols = "";
  allIcons.forEach((icon, i) => {
    let svgContent = icon.svg || "";
    if (!svgContent && icon.dataUrl && icon.dataUrl.includes("image/svg")) {
      try {
        svgContent = atob(icon.dataUrl.split(",")[1]);
      } catch {
        return;
      }
    }
    if (!svgContent) return;

    const viewBoxMatch = svgContent.match(/viewBox=["']([^"']+)["']/);
    const viewBox = viewBoxMatch ? viewBoxMatch[1] : "0 0 24 24";
    const innerMatch = svgContent.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    const innerContent = innerMatch ? innerMatch[1] : "";
    const cleanId = (icon.name || `icon-${i}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    symbols += `\n  <symbol id="${cleanId}" viewBox="${viewBox}">\n    ${innerContent.trim()}\n  </symbol>`;

    manifestIcons.push({
      id: cleanId,
      name: icon.name || `icon-${i}`,
      viewBox: viewBox,
      tags: icon.tags || [],
      folder: icon.folder || "custom",
    });
  });

  // Create embedded manifest
  const embeddedManifest = {
    version: "1.0",
    sprite: `${cleanName}.svg`,
    generated: new Date().toISOString(),
    count: manifestIcons.length,
    icons: manifestIcons,
  };

  // Create displayable SVG with grid thumbnail (for Cloudinary preview)
  const gridCols = Math.min(Math.ceil(Math.sqrt(allIcons.length)), 6);
  const gridRows = Math.ceil(allIcons.length / gridCols);
  const cellSize = 24;
  const padding = 2;
  const totalWidth = gridCols * cellSize;
  const totalHeight = gridRows * cellSize;

  let useElements = "";
  manifestIcons.forEach((icon, i) => {
    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    useElements += `\n    <use href="#${icon.id}" x="${col * cellSize + padding}" y="${row * cellSize + padding}" width="${cellSize - padding * 2}" height="${cellSize - padding * 2}"/>`;
  });

  // Visible SVG with symbols in defs + grid preview (shows thumbnail on Cloudinary)
  // Use HTML comment for manifest (script tags force Cloudinary to treat as raw)
  const manifestJson = JSON.stringify(embeddedManifest);
  const spriteContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}">
  <!-- SmΔrt Icon Sprite: ${cleanName}.svg - ${allIcons.length} icons -->
  <!-- MANIFEST:${manifestJson} -->
  <defs>${symbols}
  </defs>
  <rect width="100%" height="100%" fill="#1a1d2e"/>
  ${useElements}
</svg>`;

  // Get API credentials (shared with cloudinary-manager) - decrypt if needed
  const cloudName =
    localStorage.getItem("cloudinary-cloud-name") || "dses6pw9b";
  let apiKey = localStorage.getItem("cloudinary-api-key") || "";
  let apiSecret = localStorage.getItem("cloudinary-api-secret") || "";

  // Decrypt if encrypted
  if (apiKey && typeof decryptApiKey === "function") {
    const decryptedKey = decryptApiKey(apiKey);
    if (decryptedKey && decryptedKey !== apiKey) apiKey = decryptedKey;
  }
  if (apiSecret && typeof decryptApiKey === "function") {
    const decryptedSecret = decryptApiKey(apiSecret);
    if (decryptedSecret && decryptedSecret !== apiSecret)
      apiSecret = decryptedSecret;
  }

  // Check if API is configured
  if (apiKey && apiSecret) {
    showToast(`☁️ Uploading ${cleanName}.svg to Cloudinary...`, "info");

    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const publicId = `sprites/${cleanName}`;

      // Build params for signature - resource_type must match endpoint
      const params = {
        public_id: publicId,
        timestamp: timestamp,
        overwrite: true,
        invalidate: true,
        format: "svg", // Force SVG format preservation
      };

      // Generate signature
      const sortedParams = Object.keys(params)
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join("&");
      const encoder = new TextEncoder();
      const data = encoder.encode(sortedParams + apiSecret);
      const hashBuffer = await crypto.subtle.digest("SHA-1", data);
      const signature = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      // Build form data
      const formData = new FormData();
      const blob = new Blob([spriteContent], { type: "image/svg+xml" });
      formData.append("file", blob, `${cleanName}.svg`);
      formData.append("api_key", apiKey);
      formData.append("timestamp", timestamp);
      formData.append("signature", signature);
      formData.append("public_id", publicId);
      formData.append("overwrite", "true");
      formData.append("invalidate", "true");
      formData.append("format", "svg");

      console.log("Cloudinary upload params:", {
        cloudName,
        publicId,
        timestamp,
        hasApiKey: !!apiKey,
        hasApiSecret: !!apiSecret,
      });

      // Upload as image (SVG with proper thumbnail + deletable)
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
          method: "POST",
          body: formData,
        },
      );

      const result = await response.json();
      console.log("Cloudinary response:", result);

      if (result.secure_url) {
        await navigator.clipboard.writeText(result.secure_url);
        // Bridge to cloudinary-manager.html: append/replace this sprite in
        // the locally-tracked asset list so it shows up in the manager grid
        // without round-tripping the Admin API (CORS-blocked from browser).
        try {
          const localKey = "cloudinary-assets-local";
          const localAssets = JSON.parse(
            localStorage.getItem(localKey) || "[]",
          );
          const newAsset = {
            id: cleanName,
            publicId: result.public_id || publicId,
            version: result.version ? "v" + result.version : "",
            type: result.resource_type || "image",
            format: (result.format || "svg").toUpperCase(),
            url: result.secure_url,
            tags: result.tags || ["sprite", "smdeltart"],
            description: `SmΔrt sprite: ${manifestIcons.length} icons`,
            category: "sprites",
            width: result.width || totalWidth,
            height: result.height || totalHeight,
            bytes: result.bytes || spriteContent.length,
            iconCount: manifestIcons.length,
            iconIds: manifestIcons.map((m) => m.id),
            manifest: embeddedManifest,
            uploadedAt: new Date().toISOString(),
            local: true,
          };
          const existingIdx = localAssets.findIndex(
            (a) => a.publicId === newAsset.publicId || a.id === newAsset.id,
          );
          if (existingIdx >= 0) localAssets[existingIdx] = newAsset;
          else localAssets.push(newAsset);
          localStorage.setItem(localKey, JSON.stringify(localAssets));
        } catch (bridgeErr) {
          console.warn("cloudinary-manager bridge failed:", bridgeErr);
        }
        showToast(`✅ Uploaded ${cleanName}.svg - URL copied!`, "success");
        return;
      } else {
        throw new Error(result.error?.message || JSON.stringify(result));
      }
    } catch (e) {
      console.error("Cloudinary upload error:", e);
      showToast(
        `Upload failed: ${e.message}. Downloading locally...`,
        "warning",
      );
    }
  } else {
    showToast(
      "⚠️ Configure Cloudinary API in cloudinary-manager first. Downloading locally...",
      "warning",
    );
  }

  // Fallback: Download locally
  const blob = new Blob([spriteContent], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${cleanName}.svg`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(
    `Downloaded ${cleanName}.svg (${allIcons.length} icons)`,
    "success",
  );
}

// Load sprite from URL and import symbols into library
async function loadSpriteFromUrl(url) {
  if (!url) {
    url = prompt(
      "Enter sprite URL (Cloudinary or any CDN):",
      "https://res.cloudinary.com/dses6pw9b/raw/upload/sprites/",
    );
    if (!url) return;
  }

  try {
    showToast("Loading sprite...", "info");
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const svgText = await response.text();

    // Parse sprite and extract symbols
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    const symbols = doc.querySelectorAll("symbol");

    if (symbols.length === 0) {
      showToast("No symbols found in sprite", "warning");
      return;
    }

    // Try to extract manifest from embedded JSON (script tag or comment)
    let manifest = null;

    // Method 1: Try script tag (legacy format)
    const manifestScript = doc.querySelector('script[id="manifest"]');
    if (manifestScript) {
      try {
        manifest = JSON.parse(manifestScript.textContent);
      } catch (e) {
        console.warn("Failed to parse script manifest:", e);
      }
    }

    // Method 2: Try HTML comment format (new Cloudinary-compatible format)
    if (!manifest) {
      const commentMatch = svgText.match(/<!--\s*MANIFEST:(.+?)\s*-->/);
      if (commentMatch) {
        try {
          manifest = JSON.parse(commentMatch[1]);
        } catch (e) {
          console.warn("Failed to parse comment manifest:", e);
        }
      }
    }

    // Determine folder name from manifest or URL
    let defaultFolder = "sprite-import";
    if (manifest && manifest.sprite) {
      // Use sprite filename without extension as folder
      defaultFolder = manifest.sprite
        .replace(/\.svg$/i, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
    } else {
      // Try to extract from URL filename
      const urlMatch = url.match(/\/([^\/]+)\.svg/i);
      if (urlMatch) {
        defaultFolder = urlMatch[1].toLowerCase().replace(/[^a-z0-9]+/g, "-");
      }
    }

    // Build a lookup map from manifest icons if available
    const manifestIconMap = {};
    if (manifest && manifest.icons) {
      manifest.icons.forEach((icon) => {
        manifestIconMap[icon.id] = icon;
      });
    }

    // Load existing library
    const customIcons = JSON.parse(
      localStorage.getItem("custom-icon-library") || "[]",
    );
    let added = 0;
    const foldersToCreate = new Set();

    symbols.forEach((symbol) => {
      const id = symbol.getAttribute("id");
      const viewBox = symbol.getAttribute("viewBox") || "0 0 24 24";
      const innerHtml = symbol.innerHTML.trim();

      // Check if already exists
      if (customIcons.some((i) => i.id === id)) return;

      // Get folder from manifest or use default
      const manifestIcon = manifestIconMap[id];
      const folder = manifestIcon?.folder || defaultFolder;
      foldersToCreate.add(folder);

      // Build full SVG
      const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${innerHtml}</svg>`;

      customIcons.push({
        id: id,
        name:
          manifestIcon?.name ||
          id.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase()),
        svg: fullSvg,
        dataUrl:
          "data:image/svg+xml;base64," +
          btoa(unescape(encodeURIComponent(fullSvg))),
        viewBox: viewBox,
        folder: folder,
        tags: manifestIcon?.tags || [],
        source: "sprite",
        spriteUrl: url,
        importedAt: new Date().toISOString(),
      });
      added++;
    });

    localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));

    // Ensure all folders exist
    const folders = JSON.parse(
      localStorage.getItem("icon-custom-folders") || "[]",
    );
    foldersToCreate.forEach((folderId) => {
      if (!folders.find((f) => f.id === folderId)) {
        const folderName = folderId
          .replace(/-/g, " ")
          .replace(/^\w/g, (c) => c.toUpperCase());
        folders.push({ id: folderId, name: `📁 ${folderName}`, emoji: "📁" });
      }
    });
    localStorage.setItem("icon-custom-folders", JSON.stringify(folders));

    renderIconFolderTabs();
    loadVectorIcons();
    showToast(
      `Imported ${added} icons to ${[...foldersToCreate].join(", ")} (${symbols.length} total)`,
      "success",
    );
  } catch (e) {
    console.error("Sprite load error:", e);
    showToast(`Failed to load sprite: ${e.message}`, "error");
  }
}

// Add sprite to Clips list as an image thumbnail
function addSpriteToClips() {
  const customIcons = JSON.parse(
    localStorage.getItem("custom-icon-library") || "[]",
  );
  const skeletonIcons = JSON.parse(
    localStorage.getItem("skeleton-icon-library") || "[]",
  );

  // Get active folder tab
  const activeFolder = getActiveIconFolder();

  // Filter icons by active folder
  let allIcons = [];
  let spriteName = "icons";

  if (activeFolder === "skeleton") {
    allIcons = skeletonIcons.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    spriteName = "skeleton";
  } else if (activeFolder === "all" || activeFolder === "custom") {
    // Use custom icons only (not skeleton) for 'all' or 'custom'
    allIcons = customIcons.filter(
      (i) => i.svg || (i.dataUrl && i.dataUrl.includes("image/svg")),
    );
    spriteName = activeFolder === "all" ? "icons" : "custom";
  } else if (activeFolder && activeFolder !== "all") {
    // Specific custom folder selected
    allIcons = customIcons.filter((i) => {
      const hasSvg = i.svg || (i.dataUrl && i.dataUrl.includes("image/svg"));
      return hasSvg && i.folder === activeFolder;
    });
    spriteName = activeFolder;
  }

  if (allIcons.length === 0) {
    showToast(`No SVG icons in '${spriteName}' folder`, "info");
    return;
  }

  const cleanName =
    spriteName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "icons";

  // Build sprite SVG
  let symbols = "";
  allIcons.forEach((icon, i) => {
    let svgContent = icon.svg || "";
    if (!svgContent && icon.dataUrl && icon.dataUrl.includes("image/svg")) {
      try {
        svgContent = atob(icon.dataUrl.split(",")[1]);
      } catch {
        return;
      }
    }
    if (!svgContent) return;

    const viewBoxMatch = svgContent.match(/viewBox=["']([^"']+)["']/);
    const viewBox = viewBoxMatch ? viewBoxMatch[1] : "0 0 24 24";
    const innerMatch = svgContent.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    const innerContent = innerMatch ? innerMatch[1] : "";
    const cleanId = (icon.name || `icon-${i}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    symbols += `\n  <symbol id="${cleanId}" viewBox="${viewBox}">\n    ${innerContent.trim()}\n  </symbol>`;
  });

  // Create visible SVG for thumbnail (show icons in simple grid)
  const gridCols = Math.min(Math.ceil(Math.sqrt(allIcons.length)), 6);
  const gridRows = Math.ceil(allIcons.length / gridCols);

  let useElements = "";
  allIcons.forEach((icon, i) => {
    const cleanId = (icon.name || `icon-${i}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    // Simple percentage positioning, no custom viewBox calculations
    useElements += `<use href="#${cleanId}" x="${col * 16.66}%" y="${row * 16.66}%" width="16%" height="16%"/>`;
  });

  // Standard viewBox with percentage-based grid - no custom dimensions
  const spritePreviewSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${gridRows * 16.66}">
  <defs>${symbols}
  </defs>
  <rect width="100%" height="100%" fill="#1a1d2e"/>
  ${useElements}
</svg>`;

  // Convert to data URL
  const dataUrl =
    "data:image/svg+xml;base64," +
    btoa(unescape(encodeURIComponent(spritePreviewSvg)));

  // Add to clips - use the detected folder name
  const timestamp = new Date().toISOString();
  const newClip = {
    id: Date.now().toString(),
    content: dataUrl,
    type: "image",
    imageType: "image/svg+xml",
    timestamp,
    name: `${cleanName}.svg (${allIcons.length} icons)`,
    folder: cleanName, // Store folder name for reference
  };

  clips.unshift(newClip);
  saveClips();
  renderClips();

  showToast(
    `Added ${cleanName}.svg sprite (${allIcons.length} icons) to Clips`,
    "success",
  );
}

// Expose sprite and folder functions to global scope for onclick handlers
window.exportSpriteFile = exportSpriteFile;

// Export a lightweight JSON manifest for a sprite folder/selection.
// Rule: if no icons are selected → export all icons in the folder.
//       if icons are selected → export only the selection.
// Uses the same localStorage + folder logic as exportSpriteFile so the
// same set of icons appears in both outputs.
function exportSpriteManifestJson({ folderId, iconIds } = {}) {
  try {
    const customIcons = JSON.parse(
      localStorage.getItem("custom-icon-library") || "[]",
    );
    const skeletonIcons = JSON.parse(
      localStorage.getItem("skeleton-icon-library") || "[]",
    );

    // Resolve active folder (same logic as exportSpriteFile)
    const activeFolder = folderId || getActiveIconFolder();

    // Pick the right icon pool for this folder
    let pool = [];
    let spriteName = "icons";
    if (activeFolder === "skeleton") {
      pool = skeletonIcons;
      spriteName = "skeleton";
    } else if (
      activeFolder === "all" ||
      activeFolder === "custom" ||
      !activeFolder
    ) {
      pool = customIcons;
      spriteName = activeFolder === "all" ? "icons" : "custom";
    } else {
      // Specific custom folder
      pool = customIcons.filter((ic) => ic.folder === activeFolder);
      const folderMeta = (
        typeof getIconFolders === "function" ? getIconFolders() : []
      ).find((f) => f.id === activeFolder);
      spriteName = folderMeta?.name || activeFolder;
    }

    // Selection rule: no selection → all; selection → filter
    let icons;
    if (Array.isArray(iconIds) && iconIds.length > 0) {
      const allow = new Set(iconIds);
      icons = pool.filter((ic) => allow.has(ic.id));
      spriteName = `${spriteName}-selection`;
    } else {
      icons = pool;
    }

    if (icons.length === 0) {
      showToast(`No icons found in folder "${spriteName}"`, "info");
      return;
    }

    // Build manifest entries — extract viewBox from embedded SVG when missing
    const manifestIcons = icons.map((icon, i) => {
      let viewBox = icon.viewBox || "";
      if (!viewBox && icon.svg) {
        const m = icon.svg.match(/viewBox=["']([^"']+)["']/);
        if (m) viewBox = m[1];
      }
      if (!viewBox && icon.dataUrl) {
        try {
          const raw = atob(icon.dataUrl.split(",")[1] || "");
          const m = raw.match(/viewBox=["']([^"']+)["']/);
          if (m) viewBox = m[1];
        } catch {}
      }
      const cleanId = (icon.name || `icon-${i}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      return {
        id: icon.id || cleanId,
        name: icon.name || `Icon ${i + 1}`,
        viewBox: viewBox || "0 0 24 24",
        tags: icon.tags || [],
        folder: icon.folder || activeFolder || "custom",
        source: icon.source || "custom",
      };
    });

    const cleanName =
      spriteName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "icons";

    const manifest = {
      version: "1.0.0",
      sprite: `${cleanName}.svg`,
      generated: new Date().toISOString(),
      count: manifestIcons.length,
      icons: manifestIcons,
    };

    const blob = new Blob([JSON.stringify(manifest, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cleanName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    window._smgrLastJsonExported = true;
    showToast(
      `📄 Manifest JSON: ${manifestIcons.length} icons → ${cleanName}.json`,
      "success",
    );
  } catch (err) {
    console.error("exportSpriteManifestJson:", err);
    showToast("JSON export failed: " + err.message, "error");
  }
}
window.exportSpriteManifestJson = exportSpriteManifestJson;
window.loadSpriteFromUrl = loadSpriteFromUrl;
window.uploadSpriteToCloudinary = uploadSpriteToCloudinary;
window.addSpriteToClips = addSpriteToClips;
window.removeIconFolder = removeIconFolder;
window.vectorizeBatchEmojis = vectorizeBatchEmojis;

// Get the active folder filter for loadVectorIcons
function getActiveIconFolder() {
  return currentIconFolder;
}

// AI Vector Icon Generation — opens the Smart SVG Editor with the prompt + style hint
// pre-filled in the AI Generate section, instead of generating inline.
function setupAiVectorIconBtn() {
  const btn = document.getElementById("aiVectorIconBtn");
  if (!btn) return;

  // Build a style hint from the active source/folder so the AI matches the
  // currently-previewed library (Heroicons, Lucide, Phosphor, Tabler, …).
  function buildStyleHint() {
    const sourceSelect = document.getElementById("iconSourceSelect");
    const source = sourceSelect?.value || "all";
    const STYLE_BY_SOURCE = {
      "heroicons-outline":
        "Heroicons outline — viewBox 0 0 24 24, stroke=currentColor, stroke-width=1.5, stroke-linecap=round, stroke-linejoin=round, fill=none",
      lucide:
        "Lucide — viewBox 0 0 24 24, stroke=currentColor, stroke-width=2, stroke-linecap=round, stroke-linejoin=round, fill=none",
      ph: "Phosphor regular — viewBox 0 0 256 256, stroke=currentColor, stroke-width=16, stroke-linecap=round, stroke-linejoin=round, fill=none",
      tabler:
        "Tabler — viewBox 0 0 24 24, stroke=currentColor, stroke-width=2, stroke-linecap=round, stroke-linejoin=round, fill=none",
      skeleton:
        "Skeleton/anatomy — viewBox 0 0 24 24, stroke=currentColor, stroke-width=2, fill=none, simple line silhouette",
      custom: "Custom set — match the visual weight of the user's other icons",
      all: "Lucide-like — viewBox 0 0 24 24, stroke=currentColor, stroke-width=2, stroke-linecap=round, stroke-linejoin=round, fill=none",
    };
    return STYLE_BY_SOURCE[source] || STYLE_BY_SOURCE.all;
  }

  function navigateWithPrompt(term, opts = {}) {
    const styleHint = buildStyleHint();
    const folder = currentIconFolder || "all";
    const payload = {
      prompt: term,
      styleHint,
      sourceFolder: folder,
      sourceSelect: document.getElementById("iconSourceSelect")?.value || "all",
      variants: opts.variants || 1,
      directions: Array.isArray(opts.directions) ? opts.directions : null,
      autoFocus: true,
      autoExpand: true,
      newDoc: true,
      openedAt: new Date().toISOString(),
    };
    sessionStorage.setItem("pendingAiPrompt", JSON.stringify(payload));
    // Make sure no leftover icon payload preempts the AI flow
    sessionStorage.removeItem("pendingSvgEditorIcons");
    openClipboardApp("svg");
  }

  // Left-click: single icon → editor
  btn.addEventListener("click", () => {
    const searchInput = document.getElementById("vectorIconSearch");
    const term = searchInput ? searchInput.value.trim() : "";
    if (!term) {
      showToast("Type a description in the search box first!", "info");
      searchInput?.focus();
      return;
    }
    navigateWithPrompt(term, { variants: 1 });
  });

  // Right-click: multi-icon set → editor (variants count carried in payload)
  btn.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const searchInput = document.getElementById("vectorIconSearch");
    const term = searchInput ? searchInput.value.trim() : "";
    if (!term) {
      showToast("Type a description in the search box first!", "info");
      searchInput?.focus();
      return;
    }
    // Accept either a count ("4") or a comma-separated direction list
    // ("N,NE,E,SE,S,SW,W,NW" → 8 oriented variants generated one-by-one).
    const answer = prompt(
      "How many icon variants to generate?\n(Tip: comma-separated directions also work, e.g. N,NE,E,SE,S,SW,W,NW)",
      "4",
    );
    if (answer === null) return;
    let count;
    let directions = null;
    if (/[a-z]/i.test(answer) && answer.includes(",")) {
      directions = answer
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      count = directions.length;
    } else {
      count = parseInt(answer, 10);
    }
    if (!count || count < 1 || count > 12) {
      showToast(
        "Enter a number 1-12 or a comma-separated direction list",
        "warning",
      );
      return;
    }
    navigateWithPrompt(term, { variants: count, directions });
  });

  btn.title =
    "Open AI Generate in Smart SVG Editor (right-click: variants count)";
}

// Shared helper: text completion with WebSim → Ollama → OpenAI fallback chain.
// Returns the raw text response, or empty string if every provider failed.
async function aiTextCompletion(systemPrompt, userPrompt) {
  const isWebSim = typeof websim !== "undefined" && websim?.chat;
  const rawApiSettings = loadApiSettings();
  const apiSettings = convertApiSettingsToLegacyFormat(rawApiSettings);

  // 1) WebSim
  if (isWebSim) {
    try {
      const completion = await websim.chat.completions.create({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });
      const txt = completion?.content || "";
      if (txt) return txt;
    } catch (e) {
      console.log("aiTextCompletion: WebSim failed:", e);
    }
  }

  // 2) Ollama (local)
  const freeTextApi = rawApiSettings?.freeTextApi;
  const ollamaModel = rawApiSettings?.ollamaModel || "llama3.1";
  if (freeTextApi === "ollama") {
    try {
      const response = await fetch("http://localhost:11434/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: ollamaModel,
          prompt: `${systemPrompt}\n\nUser: ${userPrompt}`,
          stream: false,
        }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      const txt = data?.response || "";
      if (txt) return txt;
    } catch (e) {
      console.log("aiTextCompletion: Ollama failed:", e);
    }
  }

  // 3) OpenAI
  const openaiKey =
    apiSettings?.openai?.apiKey ||
    apiSettings?.text?.paidApiKey ||
    apiSettings?.paidTextApiKey;
  const openaiModel = rawApiSettings?.openaiTextModel || "gpt-4o-mini";
  if (openaiKey) {
    try {
      const response = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: openaiModel,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
            max_tokens: 1500,
          }),
        },
      );
      const data = await response.json();
      const txt = data?.choices?.[0]?.message?.content || "";
      if (txt) return txt;
    } catch (e) {
      console.log("aiTextCompletion: OpenAI failed:", e);
    }
  }

  return "";
}

// Generate multiple AI icons at once for a cohesive set.
//
// Strategy: SEQUENTIAL one-at-a-time generation rather than asking the
// model for N icons in a single response. Reasons:
//   - Per-icon focus → cleaner, more detailed paths
//   - Anchor strategy → variants 2..N get the FIRST generated icon as a
//     visual reference, so style/weight/proportions stay locked
//   - Progress feedback → toast updates as each lands
//   - Per-call retry without losing previous icons
//   - Better for "directional" sets (e.g. arrow in 8 compass directions,
//     character in 4/8/9 angles) — pass directions[] to override the
//     generic "different perspective" framing.
//
// Usage:
//   generateMultipleAiIcons("arrow", 8)                       // perspectives
//   generateMultipleAiIcons("arrow", 8, {                     // explicit dirs
//     directions: ["N","NE","E","SE","S","SW","W","NW"]
//   })
async function generateMultipleAiIcons(description, count = 4, opts = {}) {
  const directions = Array.isArray(opts.directions) ? opts.directions : null;
  const total = directions ? directions.length : count;
  showToast(`🤖 Generating ${total} icon variants (1/${total})…`, "info");

  // Shared style anchor — every call enforces this so the set is cohesive.
  const styleSpec = `- ViewBox: 0 0 24 24
- Stroke: currentColor with stroke-width="2"
- Stroke-linecap: round
- Stroke-linejoin: round
- No fill (fill="none") unless the icon requires a filled element
- Clean, minimalist style like Lucide/Heroicons
- Similar visual weight and complexity across the whole set`;

  const baseSystemPrompt = `You are an expert SVG icon designer specializing in cohesive icon sets.
Generate ONE icon at a time. The icon MUST share these characteristics for set consistency:
${styleSpec}
Output: ONLY a single <svg>...</svg> element. No markdown, no explanations, no extra text.`;

  const stored = localStorage.getItem("custom-icon-library");
  const customIcons = stored ? JSON.parse(stored) : [];
  const activeFolder = getActiveIconFolder();
  const targetFolder =
    activeFolder && activeFolder !== "all" && activeFolder !== "skeleton"
      ? activeFolder
      : "custom";

  const setId = Date.now();
  const generated = [];
  let anchor = ""; // SVG of the first successful icon — used as visual reference for the rest

  for (let i = 0; i < total; i++) {
    const dirHint = directions ? directions[i] : null;
    const variantLabel = dirHint
      ? `variant ${i + 1}/${total} — direction "${dirHint}"`
      : `variant ${i + 1}/${total} — different perspective/angle/state`;

    let userPrompt;
    if (i === 0) {
      // Anchor icon — establishes the look.
      userPrompt = `Create the FIRST icon of a ${total}-icon set for: "${description}".
This will be the visual anchor for the remaining ${total - 1} variants.
${dirHint ? `Direction/orientation: ${dirHint}.` : "Choose the most representative angle."}`;
    } else {
      // Subsequent — show the anchor so the model matches its style precisely.
      userPrompt = `Continue the icon set for: "${description}".
Match the EXACT stroke weight, line caps, geometry style and visual density of the reference icon below.
This is ${variantLabel}.

Reference icon (variant 1):
${anchor}

Now produce variant ${i + 1}: ${dirHint ? `oriented "${dirHint}"` : "a different but consistent perspective/angle/state"}.`;
    }

    try {
      let response = await aiTextCompletion(baseSystemPrompt, userPrompt);
      if (!response) throw new Error("empty response");
      response = response
        .trim()
        .replace(/```xml/g, "")
        .replace(/```svg/g, "")
        .replace(/```/g, "")
        .trim();
      const m = response.match(/<svg[\s\S]*?<\/svg>/i);
      if (!m) throw new Error("no <svg> in response");
      const svgCode = m[0];

      if (!anchor) anchor = svgCode;
      generated.push({ index: i, svg: svgCode, direction: dirHint });

      // Persist incrementally so a later failure doesn't lose progress.
      customIcons.push({
        id: `ai-set-${setId}-${i}`,
        name: dirHint ? `${description}-${dirHint}` : `${description}-${i + 1}`,
        source: "ai-multi",
        folder: targetFolder,
        svg: svgCode,
        tags: [
          description.toLowerCase(),
          "ai-generated",
          "icon-set",
          ...(dirHint ? [dirHint.toLowerCase()] : []),
        ],
        aiGenerated: true,
        metadata: {
          prompt: description,
          variantIndex: i + 1,
          totalVariants: total,
          direction: dirHint || null,
          setId: `set-${setId}`,
          generatedAt: new Date().toISOString(),
        },
      });
      localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));

      if (i + 1 < total) {
        showToast(
          `🤖 Generating ${total} icon variants (${i + 2}/${total})…`,
          "info",
        );
      }
    } catch (e) {
      console.warn(
        `[generateMultipleAiIcons] variant ${i + 1}/${total} failed:`,
        e,
      );
      // Keep going so the rest of the set still lands.
    }
  }

  // Update view
  const sourceSelect = document.getElementById("iconSourceSelect");
  if (sourceSelect && ICON_SOURCES[sourceSelect.value]) {
    sourceSelect.value = "custom";
  }
  selectIconFolder(targetFolder);

  if (!generated.length) {
    throw new Error("No valid SVGs returned for any variant");
  }
  showToast(
    `✅ Generated ${generated.length}/${total} icon variants for "${description}"`,
    generated.length === total ? "success" : "warning",
  );
}

async function generateAiVectorIcon(description) {
  // Model Audit: LLMs (Text-to-Code) are superior for SVG generation compared to Diffusion models (Text-to-Image).
  // Text-to-Image requires vectorization (tracing) which loses quality in browser.
  // GPT-4o/Claude 3.5 Sonnet excel at SVG path coordinates.

  const systemPrompt = `You are an expert SVG icon designer. 
Create a clean, minimalist vector icon based on the user's description.
Requirements:
- ViewBox: 0 0 24 24
- Stroke: currentColor (if outlined) or Fill: currentColor (if solid)
- Stroke-width: 2 (if outlined)
- Style: Consistent with Lucide/Heroicons (clean lines, rounded joins usually)
- Output: ONLY the raw <svg>...</svg> code. No markdown code blocks, no explanation.`;

  try {
    const svgRaw = await aiTextCompletion(
      systemPrompt,
      `Icon for: ${description}`,
    );
    if (!svgRaw) throw new Error("No AI provider returned a response");

    let svgCode = svgRaw.trim();

    // Cleanup markdown if present
    svgCode = svgCode
      .replace(/```xml/g, "")
      .replace(/```svg/g, "")
      .replace(/```/g, "")
      .trim();

    // Simple validation
    if (!svgCode.startsWith("<svg") || !svgCode.endsWith("</svg>")) {
      // Try to find SVG block if it's buried in text
      const match = svgCode.match(/<svg[\s\S]*?<\/svg>/);
      if (match) {
        svgCode = match[0];
      } else {
        throw new Error("Invalid SVG returned");
      }
    }

    // Add to custom library
    const stored = localStorage.getItem("custom-icon-library");
    const customIcons = stored ? JSON.parse(stored) : [];

    const newIcon = {
      id: `ai-${Date.now()}`,
      name: description,
      source: "custom",
      svg: svgCode,
      aiGenerated: true,
    };

    customIcons.push(newIcon);
    localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));

    // Force view to update to show new icon
    const sourceSelect = document.getElementById("iconSourceSelect");
    const searchInput = document.getElementById("vectorIconSearch");

    // If we're filtering by external source, switch to custom or all
    if (sourceSelect && ICON_SOURCES[sourceSelect.value]) {
      sourceSelect.value = "custom";
    }

    // Clear search to ensure we see the new icon (or keep it if it matches description)
    if (searchInput) searchInput.value = "";

    loadVectorIcons();
    showToast(`Generated icon for "${description}"`, "success");
  } catch (error) {
    console.error("AI Icon Gen Error:", error);
    throw error;
  }
}

// ==========================================
// SMART SVG EDITOR INTEGRATION
// ==========================================
let activeSvgEditorWidget = null;
let svgEditorInPortal = false; // Track if opened via portal SmartPopup

window.openSmartSvgEditor = function (iconDataOrArray) {
  // Normalize input to array
  const icons = Array.isArray(iconDataOrArray)
    ? iconDataOrArray
    : [iconDataOrArray];
  console.log("🎨 Opening SVG Editor for", icons.length, "icons");

  // Store icons in sessionStorage for the SVG Editor to pick up
  if (icons && icons.length > 0 && icons[0]) {
    sessionStorage.setItem("pendingSvgEditorIcons", JSON.stringify(icons));
  }

  openClipboardApp("svg");
};

// Global message handler for SVG editor (works across iframe boundaries)
window.addEventListener("message", (e) => {
  if (e.data.type === "EDITOR_READY") {
    // Editor is ready - send pending icons
    const icons = window._pendingSvgEditorIcons;
    if (icons && icons.length > 0) {
      // Send to source (supports both local and portal editor)
      if (e.source) {
        e.source.postMessage({ type: "LOAD_ICONS", icons: icons }, "*");
      }
    }
  } else if (e.data.type === "SAVE_EDITED") {
    const items =
      e.data.icons ||
      (Array.isArray(e.data.icon) ? e.data.icon : [e.data.icon]);
    const saveTarget = e.data.saveTarget || "custom";
    const sourceFolder = e.data.sourceFolder || "custom";
    items.forEach((item) =>
      handleSaveEditedSvg(item, saveTarget, sourceFolder),
    );
  } else if (e.data.type === "SAVE_TO_ASSET_LIBRARY") {
    // Save SVG to asset library (custom icons section)
    handleSaveToAssetLibrary(e.data.asset);
  } else if (e.data.type === "EXPORT_SELECTION") {
    handleExportSvgSelection(e.data.icons, e.data.mode);
  } else if (e.data.type === "CLOSE_EDITOR") {
    if (activeSvgEditorWidget) activeSvgEditorWidget.close();
    svgEditorInPortal = false;
  } else if (e.data.type === "BATCH_SAVE_TO_LIBRARY") {
    // Handle batch save from SVG editor
    handleBatchSaveToLibrary(e.data.icons);
  }
});

// Handle batch save from SVG editor
function handleBatchSaveToLibrary(icons) {
  if (!icons || !icons.length) {
    showToast("No icons to save", "warning");
    return;
  }

  const stored = localStorage.getItem("custom-icon-library");
  const customIcons = stored ? JSON.parse(stored) : [];
  let added = 0;
  let updated = 0;

  icons.forEach((icon) => {
    if (!icon || !icon.svg) return;

    const existingIdx = customIcons.findIndex((i) => i.id === icon.id);
    if (existingIdx >= 0) {
      customIcons[existingIdx] = {
        ...customIcons[existingIdx],
        ...icon,
        folder: customIcons[existingIdx].folder || "custom",
      };
      updated++;
    } else {
      customIcons.push({ ...icon, folder: icon.folder || "custom" });
      added++;
    }
  });

  localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));
  loadVectorIcons();
  showToast(
    `Saved ${added} new + ${updated} updated icons to library`,
    "success",
  );
}

// Handle SAVE_TO_ASSET_LIBRARY message - save to custom icons
function handleSaveToAssetLibrary(asset) {
  if (!asset || !asset.svg) {
    showToast("Invalid asset data", "error");
    return;
  }

  // Save to svg-asset-library (separate from custom-icon-library)
  const stored = localStorage.getItem("svg-asset-library");
  let assetLibrary = stored ? JSON.parse(stored) : [];

  // Check for duplicate by name
  const existingIndex = assetLibrary.findIndex((a) => a.name === asset.name);
  if (existingIndex >= 0) {
    assetLibrary[existingIndex] = asset;
    showToast(`Updated "${asset.name}" in Asset Library`, "success");
  } else {
    assetLibrary.push(asset);
    showToast(`Saved "${asset.name}" to Asset Library`, "success");
  }

  localStorage.setItem("svg-asset-library", JSON.stringify(assetLibrary));

  // Switch to custom view to see result (assets are shown with custom)
  const sourceSelect = document.getElementById("iconSourceSelect");
  if (sourceSelect) sourceSelect.value = "custom";

  loadVectorIcons(); // Refresh grid
}

function handleSaveEditedSvg(
  iconData,
  saveTarget = "custom",
  sourceFolder = "custom",
) {
  // Handle skeleton icon saves — detect skel-* IDs
  if (iconData.id && iconData.id.startsWith("skel-")) {
    const skelId = iconData.skelId || iconData.id.replace(/^skel-/, "");
    const svgContent = iconData.svg;
    if (!svgContent || !svgContent.includes("<svg")) {
      showToast("Invalid SVG for skeleton icon", "error");
      return;
    }
    // Store as custom override
    const stored = JSON.parse(localStorage.getItem("skelCustomIcons") || "{}");
    stored[skelId] = svgContent;
    localStorage.setItem("skelCustomIcons", JSON.stringify(stored));
    skelIconsCache[skelId] = svgContent;
    // Push to smart-svg-editor live
    pushSkelIconToEditor(skelId, svgContent);
    showToast(`Skeleton icon "${iconData.name || skelId}" updated!`, "success");
    // Refresh if viewing skeleton source
    const sourceSelect = document.getElementById("iconSourceSelect");
    if (
      sourceSelect &&
      (sourceSelect.value === "skeleton" || sourceSelect.value === "all")
    ) {
      loadVectorIcons();
    }
    return;
  }

  // Save to custom icons (folder-aware)
  const stored = localStorage.getItem("custom-icon-library");
  let customIcons = stored ? JSON.parse(stored) : [];

  const realId = iconData.id;
  const existingIndex = customIcons.findIndex((i) => i.id === realId);

  if (existingIndex >= 0) {
    customIcons[existingIndex].svg = iconData.svg;
    if (sourceFolder && sourceFolder !== "custom") {
      customIcons[existingIndex].folder = sourceFolder;
    }
    if (iconData.metadata)
      customIcons[existingIndex].metadata = iconData.metadata;
    // Round-trip the editor's hover/active state. The fallback in
    // selectIcon prefers icon.editorState over the embedded smde-state
    // descriptor, so a stale value here would override fresh edits.
    if (iconData.editorState !== undefined)
      customIcons[existingIndex].editorState = iconData.editorState;
    if (iconData.timeline !== undefined)
      customIcons[existingIndex].timeline = iconData.timeline;
    showToast("Icon updated!", "success");
  } else {
    const newIcon = {
      id: `custom-${Date.now()}`,
      name: iconData.name + (iconData.edited ? "" : " (Edited)"),
      source: "custom",
      folder: sourceFolder || "custom",
      svg: iconData.svg,
      metadata: iconData.metadata || {},
      editorState: iconData.editorState || null,
      timeline: iconData.timeline || null,
    };
    customIcons.push(newIcon);
    showToast("Saved as new icon!", "success");
  }

  localStorage.setItem("custom-icon-library", JSON.stringify(customIcons));

  // Switch to the relevant folder view
  if (sourceFolder && sourceFolder.startsWith("folder-")) {
    selectIconFolder(sourceFolder);
  } else {
    const sourceSelect = document.getElementById("iconSourceSelect");
    if (sourceSelect) sourceSelect.value = "custom";
    loadVectorIcons();
  }
}

function handleExportSvgSelection(icons, mode) {
  // Just copy to clipboard for now
  if (icons.length > 0) {
    const content = icons.map((i) => i.svg).join("\n");
    navigator.clipboard.writeText(content);
    showToast(
      `Copied ${icons.length} icon(s) as ${mode.toUpperCase()}`,
      "success",
    );
  }
}

// ==========================================
// INITIALIZATION
// ==========================================

// Initialize SmartWidgetSync for settings management
let widgetSync = null;

// Log security status to console (dev tools)
function updateSecurityStatus() {
  if (typeof smartAppBinding === "undefined") {
    console.log("🔐 App Binding: Module not loaded");
    return;
  }

  try {
    const status = smartAppBinding.getStatus();

    if (status.lockedOut) {
      console.warn("🔒 App Binding: LOCKED OUT - Too many failed attempts");
    } else if (status.authorized) {
      console.log(
        `🔐 App Binding: ✅ Authorized\n   App: ${status.app}\n   Permissions: ${status.permissions.join(", ")}\n   Origin: ${status.fingerprint.origin}`,
      );
    } else {
      console.warn(
        `🔐 App Binding: ❌ Not authorized\n   Origin: ${status.fingerprint?.origin || "unknown"}`,
      );
    }
  } catch (e) {
    console.error("🔐 App Binding: Error -", e.message);
  }
}

// Detect if running in portal iframe and setup accordingly
function setupPortalContext() {
  const isInIframe = window.parent !== window;
  const closeBtn = document.getElementById("closeWidgetBtn");

  if (isInIframe) {
    // Show close button in portal context
    if (closeBtn) {
      closeBtn.style.display = "block";
    }
    console.log("📋 Clipboard running in portal context");
  } else {
    // Standalone mode - apply detached styles
    document.body.classList.add("detached-mode");
    console.log("📋 Clipboard running standalone");
  }
}

// Close widget - notify parent or close window
function closeWidget() {
  if (window.parent !== window) {
    // In portal - try to close via parent's SmartPopup
    try {
      if (window.parent.SmartPopup && window.parent.SmartPopup.closeWidget) {
        window.parent.SmartPopup.closeWidget("clipboard-manager");
      } else {
        // Fallback - send message to parent
        window.parent.postMessage(
          { type: "CLOSE_WIDGET", widget: "clipboard-manager" },
          "*",
        );
      }
    } catch (e) {
      console.log("Could not close via parent:", e);
    }
  } else {
    // Standalone - close window
    window.close();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Setup portal context detection
  setupPortalContext();

  if (!clipboardInput || !clipsList || !clipsCount) {
    console.error("Initialization failed: Required DOM elements not found.");
    return;
  }

  // Update security status indicator
  setTimeout(updateSecurityStatus, 100);

  // Initialize Widget Sync Manager
  if (typeof SmartWidgetSync !== "undefined") {
    widgetSync = new SmartWidgetSync("clipboard-manager");

    // Listen for settings changes from api-settings widget
    widgetSync.onSettingsChange((newSettings, oldSettings) => {
      console.log("🔄 [clipboard-manager] Settings updated by another widget");
      // Refresh any UI that depends on API settings
      if (typeof updateAiLabProviderDisplay === "function") {
        updateAiLabProviderDisplay();
      }
    });

    // Validate current settings
    const validation = widgetSync.validateSettings();
    if (!validation.valid) {
      console.warn(
        "⚠️ [clipboard-manager] Settings validation issues:",
        validation.issues,
      );
    }

    // Debug info
    widgetSync.debug();
  } else {
    console.warn("⚠️ SmartWidgetSync not loaded - sync features disabled");
  }

  // Common widgets-app bridge owns cross-origin API Settings messages and
  // session-only proxy credentials. Clipboard Manager only refreshes its UI.
  window.SmartApiSettingsBridge?.subscribe(() => {
    if (typeof updateAiLabProviderDisplay === "function") {
      updateAiLabProviderDisplay();
    }
  });

  // Listen for localStorage changes from other tabs/windows (API Settings)
  window.addEventListener("storage", (e) => {
    // Listen for both API settings AND test status changes
    if (
      e.key === "smdeltartApiSettings" ||
      e.key === "cadAiApiSettings" ||
      e.key === "smdeltartApiTestStatus"
    ) {
      console.log(`🔄 [storage] ${e.key} changed externally, refreshing...`);
      if (typeof updateAiLabProviderDisplay === "function") {
        updateAiLabProviderDisplay();
      }
    }
  });

  // Listen for direct bridge saves from embedded api-settings iframe.
  window.addEventListener("message", (event) => {
    const message = event?.data || {};
    if (message.type !== "smart-widget") return;
    if (message.action !== "settings-saved") return;

    if (!isTrustedApiSettingsOrigin(event.origin)) {
      console.warn(
        `⚠️ Ignored API settings message from untrusted origin: ${event.origin}`,
      );
      return;
    }

    cacheIncomingApiSettings(message.data);
    console.log("🔄 [message] API settings received and cached via bridge");
    if (typeof updateAiLabProviderDisplay === "function") {
      updateAiLabProviderDisplay();
    }
  });

  // Initialize core functionality
  loadClips();
  initSortable();
  loadTheme();
  updateClipsCount();
  setupImageModalOverlay();
  setupLinkModal();
  setupPathModal();
  setupEventListeners();

  // Initialize Smart Settings Panels
  initSmartSettingsPanels();

  // Initialize AI Lab
  initAiLabElements();
  setupAiLabEventListeners();

  // Initialize AI Provider Status Display
  updateAiLabProviderDisplay();

  // Load library content
  loadTextSnippets();
  loadEmojis();
  renderIconFolderTabs();
  loadVectorIcons();

  // Load icons with metadata support (async)
  loadLibraryMetadata()
    .then(() => {
      loadStoredIcons();
      console.log("📚 Library metadata loaded, icons initialized");
    })
    .catch((e) => {
      loadStoredIcons(); // Fallback to sync version
      console.log("📚 Using fallback icons (no metadata)");
    });

  // Load Cloudinary assets (async)
  loadCloudinaryAssets()
    .then(() => {
      console.log("☁️ Cloudinary assets ready for AI Lab");
    })
    .catch((e) => {
      console.warn("☁️ Cloudinary assets not available:", e);
    });

  // Setup emoji search and AI button
  setupEmojiSearch();
  setupAiEmojiButton();
  setupAiVectorIconBtn();

  // Setup Enigma Vault
  setupEnigmaVault();

  // Initialize collapsible sections and view toggles
  restoreCollapsedSections();
  restoreTssCollapsedSections();
  restoreAiLabCollapsedSections();
  initSnippetViewToggle();
  initEmojiTagFilter();

  // Update path displays
  updatePathDisplay("text");
  updatePathDisplay("emoji");
  updatePathDisplay("icon");

  // Scan directories for available files
  scanDirectoriesForFiles();

  // Skeleton icons now integrated into Icons section (select "Skeleton" source)

  // Check if returning from SVG editor with a target section
  const openTarget = sessionStorage.getItem("clipboardOpenTarget");
  if (openTarget) {
    sessionStorage.removeItem("clipboardOpenTarget");
    try {
      const target = JSON.parse(openTarget);
      if (target.tab) switchTab(target.tab);
      if (target.section) {
        // Ensure the target section is expanded
        const section = document.getElementById(target.section);
        if (section && section.classList.contains("collapsed")) {
          toggleSectionCollapse(target.section);
        }
        // Scroll it into view
        setTimeout(
          () => section?.scrollIntoView({ behavior: "smooth", block: "start" }),
          200,
        );
      }
      if (target.folder) {
        selectIconFolder(target.folder);
      }
    } catch (e) {
      /* ignore parse errors */
    }
  } else {
    // Set default tab
    switchTab("clipboard");
  }
});

// ==========================================
// SMART SETTINGS PANELS
// ==========================================

function initSmartSettingsPanels() {
  // Library Settings Panel
  const libraryToggle = document.getElementById("librarySettingsToggle");
  const libraryContent = document.getElementById("librarySettingsContent");

  if (libraryToggle && libraryContent) {
    libraryToggle.addEventListener("click", () => {
      libraryToggle.classList.toggle("expanded");
      libraryContent.classList.toggle("expanded");
      saveSmartSettings();
    });

    // Library grid size change - affects Assets only, not Emojis
    // Sort By change
    const sortBySelect = document.getElementById("librarySortBy");
    if (sortBySelect) {
      sortBySelect.addEventListener("change", (e) => {
        sortAssetLibrary(e.target.value);
        saveSmartSettings();
      });
    }

    // Show Labels change
    const showLabelsCheckbox = document.getElementById("libraryShowLabels");
    if (showLabelsCheckbox) {
      showLabelsCheckbox.addEventListener("change", (e) => {
        toggleAssetLabels(e.target.checked);
        saveSmartSettings();
      });
    }

    // Emoji thumbnail size slider — drives --emoji-thumb-size on :root
    // so every Library tab (Emoji, Icons, IceOff tiles) re-flows live.
    const emojiThumbSize = document.getElementById("emojiThumbSize");
    if (emojiThumbSize) {
      emojiThumbSize.addEventListener("input", (e) => {
        applyEmojiThumbSize(parseInt(e.target.value, 10));
        saveSmartSettings();
      });
    }

    // SVG / PNG icon thumbnail size slider — drives --icon-thumb-size.
    const iconThumbSize = document.getElementById("iconThumbSize");
    if (iconThumbSize) {
      iconThumbSize.addEventListener("input", (e) => {
        applyIconThumbSize(parseInt(e.target.value, 10));
        saveSmartSettings();
      });
    }

    // Reset Encryption Password button - now uses unified vault
    const resetPwdBtn = document.getElementById("resetEncryptionPwdBtn");
    if (resetPwdBtn) {
      resetPwdBtn.addEventListener("click", () => {
        // Show unified vault popup for management
        ClipboardVault.showVaultPopup({
          headerTitle: "Encryption Settings",
          context: "settings",
        });
      });
    }
  }

  // AI Lab Settings Panel
  const aiLabToggle = document.getElementById("aiLabSettingsToggle");
  const aiLabContent = document.getElementById("aiLabSettingsContent");

  if (aiLabToggle && aiLabContent) {
    aiLabToggle.addEventListener("click", () => {
      aiLabToggle.classList.toggle("expanded");
      aiLabContent.classList.toggle("expanded");
      saveSmartSettings();
    });
  }

  // Load saved settings
  loadSmartSettings();
}

// Sort library items by criteria (Assets and Icons)
function sortAssetLibrary(sortBy) {
  // 1. Sort Assets
  const iconLibrary = document.getElementById("iconLibrary");
  if (iconLibrary) {
    const items = Array.from(iconLibrary.querySelectorAll(".library-item"));
    if (items.length > 0) {
      items.sort((a, b) => {
        switch (sortBy) {
          case "name":
            return (a.dataset.name || "").localeCompare(b.dataset.name || "");
          case "type":
            return (a.dataset.type || "").localeCompare(b.dataset.type || "");
          case "date":
          default:
            return (
              new Date(b.dataset.addedDate || 0) -
              new Date(a.dataset.addedDate || 0)
            );
        }
      });
      items.forEach((item) => iconLibrary.appendChild(item));
    }
  }

  // 2. Sort Vector Icons (Local only - external are API driven)
  const vectorLibrary = document.getElementById("vectorIconsLibrary");
  const sourceSelect = document.getElementById("iconSourceSelect");

  // Only sort if showing local icons (external ones are managed by infinite scroll logic)
  if (vectorLibrary && sourceSelect && !ICON_SOURCES[sourceSelect.value]) {
    const vItems = Array.from(
      vectorLibrary.querySelectorAll(".vector-icon-item"),
    );
    if (vItems.length > 0) {
      vItems.sort((a, b) => {
        switch (sortBy) {
          case "name":
            return (a.dataset.name || "").localeCompare(b.dataset.name || "");
          case "date":
            return (
              parseInt(b.dataset.added || 0) - parseInt(a.dataset.added || 0)
            );
          default:
            return 0; // Default is likely 'date' for local usually
        }
      });
      vItems.forEach((item) => vectorLibrary.appendChild(item));
    }
  } else if (
    vectorLibrary &&
    sourceSelect &&
    ICON_SOURCES[sourceSelect.value]
  ) {
    // For external icons, re-sort the source array and re-render if needed
    if (currentExternalIcons && currentExternalIcons.length > 0) {
      if (sortBy === "name") {
        currentExternalIcons.sort((a, b) => a.name.localeCompare(b.name));
      }
      // Trigger re-render logic
      displayedExternalIconsCount = 0;
      vectorLibrary.innerHTML = "";
      // Re-apply filter
      const searchFilter =
        document.getElementById("vectorIconSearch")?.value || "";
      const searchTerms = getSearchTerms(searchFilter);
      filteredExternalIcons = currentExternalIcons;
      if (searchFilter) {
        filteredExternalIcons = currentExternalIcons.filter((icon) => {
          const name = icon.name.toLowerCase();
          return searchTerms.some((term) => name.includes(term));
        });
      }
      renderExternalIconsBatch(searchTerms);
    }
  }
}

// Toggle asset labels visibility (for Assets, Icons, and Emojis)
function toggleAssetLabels(show) {
  const iconLibrary = document.getElementById("iconLibrary");
  const vectorIconsLibrary = document.getElementById("vectorIconsLibrary");
  const emojiLibrary = document.getElementById("emojiLibrary");
  if (iconLibrary) {
    iconLibrary.classList.toggle("show-labels", show);
  }
  if (vectorIconsLibrary) {
    vectorIconsLibrary.classList.toggle("show-labels", show);
  }
  if (emojiLibrary) {
    emojiLibrary.classList.toggle("show-labels", show);
  }
}

/**
 * Apply emoji-glyph thumbnail size (in px) by setting the
 * `--emoji-thumb-size` CSS variable on the document root. Every
 * Library tab (Emoji grid, Icons grid, IceOff tiles, etc.) reads
 * this variable so the layout reflows live as the slider moves.
 * Also keeps the slider's value-readout label in sync.
 */
function applyEmojiThumbSize(px) {
  const size = Math.max(12, Math.min(96, Number(px) || 32));
  document.documentElement.style.setProperty("--emoji-thumb-size", `${size}px`);
  const readout = document.getElementById("emojiThumbSizeValue");
  if (readout) readout.textContent = `${size}px`;
  const slider = document.getElementById("emojiThumbSize");
  if (slider && slider.value !== String(size)) slider.value = String(size);
}

/**
 * Apply SVG/PNG icon thumbnail size (in px) by setting the
 * `--icon-thumb-size` CSS variable on the document root. Standardises
 * sizing across every icon source (custom uploads + external icon
 * libraries + emoji2svg variants) so the user controls them with a
 * single slider.
 */
function applyIconThumbSize(px) {
  const size = Math.max(12, Math.min(144, Number(px) || 36));
  document.documentElement.style.setProperty("--icon-thumb-size", `${size}px`);
  const readout = document.getElementById("iconThumbSizeValue");
  if (readout) readout.textContent = `${size}px`;
  const slider = document.getElementById("iconThumbSize");
  if (slider && slider.value !== String(size)) slider.value = String(size);
}

function saveSmartSettings() {
  const settings = {
    library: {
      expanded: document
        .getElementById("librarySettingsToggle")
        ?.classList.contains("expanded"),
      sortBy: document.getElementById("librarySortBy")?.value || "name",
      showLabels:
        document.getElementById("libraryShowLabels")?.checked ?? false,
      autoLoad: document.getElementById("libraryAutoLoad")?.checked ?? true,
      emojiThumbSize: parseInt(
        document.getElementById("emojiThumbSize")?.value || "32",
        10,
      ),
      iconThumbSize: parseInt(
        document.getElementById("iconThumbSize")?.value || "36",
        10,
      ),
    },
    aiLab: {
      expanded: document
        .getElementById("aiLabSettingsToggle")
        ?.classList.contains("expanded"),
      textModel:
        document.getElementById("aiTextModelSelect")?.value || "gpt-4o",
      temperature: document.getElementById("aiTemperature")?.value || "0.7",
      maxTokens: document.getElementById("aiMaxTokens")?.value || "512",
      tone: document.getElementById("aiTone")?.value || "",
      streamResponse:
        document.getElementById("aiStreamResponse")?.checked ?? false,
      autoSave: document.getElementById("aiAutoSave")?.checked ?? true,
      rememberContext:
        document.getElementById("aiRememberContext")?.checked ?? false,
      promptStudio: getPromptStudioOptions(),
    },
  };
  localStorage.setItem("smdeltartSmartSettings", JSON.stringify(settings));
}

function loadSmartSettings() {
  try {
    const saved = localStorage.getItem("smdeltartSmartSettings");
    if (!saved) {
      // First run — still apply default thumb sizes so the slider
      // value-readouts mirror the default CSS-var values.
      applyEmojiThumbSize(32);
      applyIconThumbSize(36);
      return;
    }

    const settings = JSON.parse(saved);

    // Library settings
    if (settings.library) {
      // Always start collapsed - don't auto-expand
      // if (settings.library.expanded) {
      //     document.getElementById('librarySettingsToggle')?.classList.add('expanded');
      //     document.getElementById('librarySettingsContent')?.classList.add('expanded');
      // }

      const sortBy = document.getElementById("librarySortBy");
      if (sortBy) sortBy.value = settings.library.sortBy || "name";

      const showLabels = document.getElementById("libraryShowLabels");
      if (showLabels) {
        showLabels.checked = settings.library.showLabels ?? false;
        toggleAssetLabels(settings.library.showLabels ?? false);
      }

      const autoLoad = document.getElementById("libraryAutoLoad");
      if (autoLoad) autoLoad.checked = settings.library.autoLoad ?? true;

      // Restore thumbnail sizes (emoji glyphs + SVG/PNG icons). These
      // drive CSS variables on :root so every Library tab reflows
      // without re-rendering individual items.
      applyEmojiThumbSize(settings.library.emojiThumbSize ?? 32);
      applyIconThumbSize(settings.library.iconThumbSize ?? 36);
    }

    // AI Lab settings
    if (settings.aiLab) {
      if (settings.aiLab.expanded) {
        document
          .getElementById("aiLabSettingsToggle")
          ?.classList.add("expanded");
        document
          .getElementById("aiLabSettingsContent")
          ?.classList.add("expanded");
      }

      const textModel = document.getElementById("aiTextModelSelect");
      if (textModel) textModel.value = settings.aiLab.textModel || "gpt-4o";

      const temperature = document.getElementById("aiTemperature");
      if (temperature) {
        temperature.value = settings.aiLab.temperature || "0.7";
        const tempValue = document.getElementById("tempValue");
        if (tempValue) tempValue.textContent = temperature.value;
      }

      const maxTokens = document.getElementById("aiMaxTokens");
      if (maxTokens) maxTokens.value = settings.aiLab.maxTokens || "512";

      const tone = document.getElementById("aiTone");
      if (tone) tone.value = settings.aiLab.tone || "";

      const streamResponse = document.getElementById("aiStreamResponse");
      if (streamResponse)
        streamResponse.checked = settings.aiLab.streamResponse ?? false;

      const autoSave = document.getElementById("aiAutoSave");
      if (autoSave) autoSave.checked = settings.aiLab.autoSave ?? true;

      const rememberContext = document.getElementById("aiRememberContext");
      if (rememberContext) {
        rememberContext.checked = settings.aiLab.rememberContext ?? false;
      }

      const promptSettings = settings.aiLab.promptStudio;
      if (promptSettings) {
        const studio = document.getElementById("promptStudio");
        const studioToggle = document.getElementById("promptStudioToggle");
        const isStudioExpanded = promptSettings.expanded === true;
        studio?.classList.toggle("expanded", isStudioExpanded);
        studioToggle?.setAttribute(
          "aria-expanded",
          String(isStudioExpanded),
        );

        const valueControls = {
          promptStudioPreset: promptSettings.preset,
          promptStudioTarget: promptSettings.target,
          promptStudioTask: promptSettings.taskType,
          promptStudioDepth: promptSettings.depth,
          promptStudioComplexity: promptSettings.complexity,
        };
        Object.entries(valueControls).forEach(([id, value]) => {
          const control = document.getElementById(id);
          if (control && value !== undefined) control.value = value;
        });

        const checkControls = {
          promptStudioPreserveTerms: promptSettings.preserveTerms,
          promptStudioAcceptance: promptSettings.acceptance,
          promptStudioValidation: promptSettings.validation,
          promptStudioPhases: promptSettings.phases,
          promptStudioQuestions: promptSettings.questions,
        };
        Object.entries(checkControls).forEach(([id, checked]) => {
          const control = document.getElementById(id);
          if (control && checked !== undefined) control.checked = checked;
        });
      }
    }

    console.log("✅ Smart settings loaded");
  } catch (e) {
    console.warn("Failed to load smart settings:", e);
  }
}

// ==========================================
// AI LAB MODULE - Merged from aiLab.js
// ==========================================

// --- Environment & API Settings Detection ---
function isWebSimEnvironment() {
  return (
    window.location.hostname.includes("websim.ai") ||
    window.location.hostname.includes("websim") ||
    typeof websim !== "undefined"
  );
}

// ====================================================================
// 🔐 API KEY ENCRYPTION/DECRYPTION (from API Settings v2.1)
// ====================================================================
const ApiKeyEncryption = {
  SECRET_KEY: "Sm\u0394rt2025!ApiKey#Secure",

  // XOR encrypt/decrypt (symmetric)
  xorCipher(text, key) {
    let result = "";
    for (let i = 0; i < text.length; i++) {
      result += String.fromCharCode(
        text.charCodeAt(i) ^ key.charCodeAt(i % key.length),
      );
    }
    return result;
  },

  // Decrypt API key from storage
  decrypt(encryptedText) {
    if (!encryptedText) return "";
    // Check if it's encrypted
    if (!this.isEncrypted(encryptedText)) {
      return encryptedText; // Return as-is if not encrypted
    }
    try {
      const base64 = encryptedText.substring(4); // Remove 'ENC:' prefix
      const xored = decodeURIComponent(escape(atob(base64)));
      return this.xorCipher(xored, this.SECRET_KEY);
    } catch (e) {
      console.warn("🔐 Decryption failed:", e);
      return "";
    }
  },

  // Check if value is encrypted
  isEncrypted(value) {
    return /^ENC:/i.test(String(value || "").trim());
  },
};

// Helper to decrypt API key (shorthand)
function decryptApiKey(key) {
  if (!key) return "";
  const decrypted = ApiKeyEncryption.decrypt(key);
  if (ApiKeyEncryption.isEncrypted(key)) {
    console.log("🔐 Decrypted API key for provider request");
  }
  return decrypted && !ApiKeyEncryption.isEncrypted(decrypted) ? decrypted : "";
}

// ====================================================================
// 🔒 CLIPBOARD CONTENT ENCRYPTION (Password Protected)
// ====================================================================
const ClipboardEncryption = {
  // Generate key from password using PBKDF2-like approach
  async deriveKey(password, salt) {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: encoder.encode(salt),
        iterations: 100000,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  },

  // Encrypt data with password
  async encrypt(data, password) {
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await this.deriveKey(password, this.arrayToBase64(salt));

      const encoder = new TextEncoder();
      const dataStr = typeof data === "string" ? data : JSON.stringify(data);
      const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        encoder.encode(dataStr),
      );

      return {
        encrypted: this.arrayToBase64(new Uint8Array(encrypted)),
        salt: this.arrayToBase64(salt),
        iv: this.arrayToBase64(iv),
        version: "1.0",
      };
    } catch (e) {
      console.error("🔒 Encryption failed:", e);
      throw new Error("Encryption failed: " + e.message);
    }
  },

  // Decrypt data with password
  async decrypt(encryptedData, password) {
    try {
      const salt = this.base64ToArray(encryptedData.salt);
      const iv = this.base64ToArray(encryptedData.iv);
      const data = this.base64ToArray(encryptedData.encrypted);

      const key = await this.deriveKey(password, this.arrayToBase64(salt));

      const decrypted = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        key,
        data,
      );

      const decoder = new TextDecoder();
      const decryptedStr = decoder.decode(decrypted);

      try {
        return JSON.parse(decryptedStr);
      } catch {
        return decryptedStr;
      }
    } catch (e) {
      console.error("🔒 Decryption failed:", e);
      throw new Error("Wrong password or corrupted data");
    }
  },

  // Helper: Uint8Array to Base64
  arrayToBase64(arr) {
    return btoa(String.fromCharCode(...arr));
  },

  // Helper: Base64 to Uint8Array
  base64ToArray(base64) {
    const binary = atob(base64);
    const arr = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      arr[i] = binary.charCodeAt(i);
    }
    return arr;
  },

  // Check if data is encrypted
  isEncrypted(data) {
    return (
      data &&
      typeof data === "object" &&
      data.encrypted &&
      data.salt &&
      data.iv &&
      data.version
    );
  },
};

// ====================================================================
// 🧪 API TEST STATUS - Read test results from api-settings
// ====================================================================
// Load API test status saved by api-settings.html (indicates which APIs passed tests)
function loadApiTestStatus() {
  try {
    const saved = localStorage.getItem("smdeltartApiTestStatus");
    if (saved) {
      const status = JSON.parse(saved);
      console.log("🧪 API Test Status loaded:", status);
      return status;
    }
  } catch (e) {
    console.warn("⚠️ Could not load API test status:", e);
  }
  return null;
}

// Check if a specific API type has passed tests (from api-settings)
function isApiValidated(apiType) {
  const testStatus = loadApiTestStatus();
  if (!testStatus) return false;

  switch (apiType) {
    case "text":
      return testStatus.paidTextStatus || testStatus.freeTextStatus;
    case "image":
      return testStatus.paidImageStatus || testStatus.freeImageStatus;
    case "video":
      return testStatus.paidVideoStatus || testStatus.freeVideoStatus;
    case "tts":
      return testStatus.externalTtsStatus;
    default:
      return false;
  }
}

// Get combined API status (settings + test validation)
function getApiStatus() {
  const settings = loadApiSettings();
  const testStatus = loadApiTestStatus();
  const providerMode = getProviderMode(settings);
  const proxyMode = providerMode === "proxy";
  const freeTextNoKeyProviders = new Set(["ollama", "sambanova"]);
  const freeImageNoKeyProviders = new Set([
    "pollinations",
    "picsum",
    "unsplash",
    "ollama-vision",
  ]);

  return {
    hasSettings: !!settings,
    testStatus: testStatus,
    text: {
      configured:
        (proxyMode &&
          !!(
            settings?.paidTextApi ||
            settings?.freeTextApi ||
            settings?.paidTextApiRadio ||
            settings?.freeTextApiRadio
          )) ||
        !!settings?.paidTextApiKey ||
        !!settings?.freeTextApiKey ||
        freeTextNoKeyProviders.has(settings?.freeTextApi),
      validated: testStatus?.paidTextStatus || testStatus?.freeTextStatus,
    },
    image: {
      configured:
        (proxyMode &&
          !!(
            settings?.paidImageApi ||
            settings?.freeImageApi ||
            settings?.paidImageApiRadio ||
            settings?.freeImageApiRadio
          )) ||
        !!settings?.paidImageApiKey ||
        !!settings?.freeImageApiKey ||
        freeImageNoKeyProviders.has(settings?.freeImageApi),
      validated: testStatus?.paidImageStatus || testStatus?.freeImageStatus,
    },
    video: {
      configured: !!settings?.paidVideoApiKey || !!settings?.freeVideoApiKey,
      validated: testStatus?.paidVideoStatus || testStatus?.freeVideoStatus,
    },
    tts: {
      configured:
        !!settings?.externalTtsApiKey || settings?.browserTtsRadio === true,
      validated:
        testStatus?.externalTtsStatus || settings?.browserTtsRadio === true,
    },
    lastTested: testStatus?.lastTested,
  };
}

function getProviderMode(settings) {
  if (window.SmartApiSettingsBridge) {
    return window.SmartApiSettingsBridge.getProviderMode(settings || {});
  }
  if (!settings || typeof settings !== "object") return "byok";
  if (settings.modeProxy === true || settings.providerMode === "proxy") {
    return "proxy";
  }
  if (settings.vercelApiRadio === true) {
    return "proxy";
  }
  return "byok";
}

// Helper function to convert new API settings structure to legacy format for backward compatibility
function convertApiSettingsToLegacyFormat(apiSettings) {
  if (!apiSettings) {
    console.warn("⚠️ convertApiSettingsToLegacyFormat: No settings provided!");
    return null;
  }

  console.log("🔄 Converting API settings to legacy format...");

  const legacy = {
    text: {},
    image: {},
    translation: {},
    openai: {},
  };

  // Carry the provider mode (byok | proxy) into the legacy format so the
  // generation pipelines can allow proxy calls without a local API key.
  legacy.providerMode = getProviderMode(apiSettings);

  // Convert text API settings
  const textProvider = getProviderFromSettings(apiSettings, "text");
  if (textProvider === "paid") {
    legacy.text.provider = "external";
    legacy.text.paidApi = apiSettings.paidTextApi || "openai";
    legacy.text.paidApiKey = decryptApiKey(apiSettings.paidTextApiKey || "");
    console.log(
      "📝 Text API configured:",
      legacy.text.paidApi,
      legacy.text.paidApiKey ? "(key DECRYPTED ✅)" : "(NO KEY!)",
    );
  } else if (textProvider === "free") {
    legacy.text.provider = "external";
    legacy.text.freeApi = apiSettings.freeTextApi || "groq";
    legacy.text.freeApiKey = decryptApiKey(apiSettings.freeTextApiKey || "");
    console.log(
      "📝 Text API (free):",
      legacy.text.freeApi,
      legacy.text.freeApiKey ? "(key DECRYPTED ✅)" : "(NO KEY!)",
    );
  } else {
    legacy.text.provider = "websim";
    console.log("📝 Text API: websim (default)");
  }

  // Convert image API settings
  const imageProvider = getProviderFromSettings(apiSettings, "image");
  if (imageProvider === "paid") {
    legacy.image.provider = "external";
    legacy.image.paidApi = apiSettings.paidImageApi || "openai";
    legacy.image.paidApiKey = decryptApiKey(apiSettings.paidImageApiKey || "");
  } else if (imageProvider === "free") {
    legacy.image.provider = "external";
    legacy.image.freeApi = apiSettings.freeImageApi || "huggingface";
    legacy.image.freeApiKey = decryptApiKey(apiSettings.freeImageApiKey || "");
  } else {
    legacy.image.provider = "websim";
  }

  // Set legacy OpenAI key if available (decrypt it too)
  legacy.openai.apiKey = decryptApiKey(
    apiSettings.paidTextApiKey || apiSettings.paidImageApiKey || "",
  );

  console.log("✅ Legacy format conversion complete:", {
    textProvider: legacy.text.provider,
    textApi: legacy.text.paidApi || legacy.text.freeApi || "",
    hasTextKey: !!(legacy.text.paidApiKey || legacy.text.freeApiKey),
    imageProvider: legacy.image.provider,
    imageApi: legacy.image.paidApi || legacy.image.freeApi || "",
    hasImageKey: !!(legacy.image.paidApiKey || legacy.image.freeApiKey),
    hasOpenAiKey: !!legacy.openai.apiKey,
  });
  return legacy;
}

function loadApiSettings() {
  try {
    // The common bridge merges legacy/current localStorage with the
    // session-scoped proxy token received from API Settings postMessage.
    const bridged = window.SmartApiSettingsBridge?.getSettings?.();
    if (bridged && Object.keys(bridged).length) {
      console.log(
        "🌉 Loaded API settings through common widgets bridge:",
        Object.keys(bridged).length,
        "fields",
      );
      return bridged;
    }

    // ════════════════════════════════════════════════════════════════
    // Application Binding Protection - Verify authorization first
    // ════════════════════════════════════════════════════════════════
    if (typeof smartAppBinding !== "undefined") {
      const status = smartAppBinding.getStatus();
      console.log("🔐 App Binding Status:", {
        app: status.app,
        authorized: status.authorized,
        permissions: status.permissions,
      });

      if (!status.authorized) {
        console.error("🚫 Not authorized to access API settings:", status);
        showToast?.(
          "⚠️ Application not authorized to access API settings",
          "error",
        );
        return null;
      }

      // Request access token for protected retrieval
      const tokenResult =
        smartAppBinding.requestAccessToken("clipboard-manager");
      if (tokenResult.success) {
        console.log(
          "🎫 Access token obtained, expires in:",
          Math.round(tokenResult.expiresIn / 1000) + "s",
        );

        // Use protected settings retrieval
        const protectedResult = smartAppBinding.getProtectedSettings(
          tokenResult.token,
        );
        if (protectedResult.success) {
          console.log("✅ Loaded settings via protected channel:", {
            source: protectedResult.source,
            keys: Object.keys(protectedResult.settings).length,
            warning: protectedResult.warning || "none",
          });
          return protectedResult.settings;
        } else {
          console.warn(
            "⚠️ Protected retrieval failed:",
            protectedResult.reason,
          );
          // Fall through to legacy method
        }
      } else {
        console.warn("⚠️ Token request failed:", tokenResult.reason);
      }
    } else {
      console.log(
        "ℹ️ App binding not loaded, using direct localStorage access",
      );
    }
    // ════════════════════════════════════════════════════════════════

    // Primary source: smdeltartApiSettings (current app settings).
    const smdeltartSaved = localStorage.getItem("smdeltartApiSettings");
    if (smdeltartSaved) {
      const parsed = JSON.parse(smdeltartSaved);
      console.log(
        "📦 Loaded from smdeltartApiSettings (encrypted):",
        Object.keys(parsed).length,
        "keys",
      );
      console.log("📋 Radio states:", {
        websimApiRadio: parsed.websimApiRadio,
        paidTextApiRadio: parsed.paidTextApiRadio,
        freeTextApiRadio: parsed.freeTextApiRadio,
        paidTextApi: parsed.paidTextApi,
        paidTextApiKey: parsed.paidTextApiKey ? "***SET***" : "EMPTY",
      });
      return parsed;
    }

    // Legacy fallback: cadAiApiSettings (plain keys, manager compatibility).
    const cadAiSaved = localStorage.getItem("cadAiApiSettings");
    if (cadAiSaved) {
      const parsed = JSON.parse(cadAiSaved);
      console.log(
        "📦 Loaded from cadAiApiSettings (plain keys):",
        Object.keys(parsed).length,
        "keys",
      );
      return parsed;
    }

    const smartApiSaved = localStorage.getItem("smartApiSettings");
    if (smartApiSaved) {
      console.log("📦 Loaded from smartApiSettings (legacy)");
      return JSON.parse(smartApiSaved);
    }

    // Fall back to old key if exists
    const oldSaved = localStorage.getItem("ai-api-settings");
    if (oldSaved) {
      console.log("📦 Loaded from ai-api-settings (old format)");
      return JSON.parse(oldSaved);
    }

    console.warn("⚠️ No API settings found in localStorage!");
    return null;
  } catch (e) {
    console.error("❌ Error loading API settings:", e);
    return null;
  }
}

// Helper function to determine which provider is selected for a given API type
function getProviderFromSettings(apiSettings, apiType) {
  const typeCapitalized = apiType.charAt(0).toUpperCase() + apiType.slice(1);
  const activeProviderKey = `active${typeCapitalized}Provider`;
  const activeProvider = (apiSettings?.[activeProviderKey] || "")
    .toString()
    .toLowerCase();

  // Prefer explicit provider flags when settings include them.
  if (["paid", "free", "websim"].includes(activeProvider)) {
    console.log(`🔘 ${apiType} provider: ${activeProvider} (active provider)`);
    return activeProvider;
  }

  // Check radio button selections based on their IDs
  // v2.1 uses 'websimApiRadio' for text, 'websimImageRadio' for image
  if (apiType === "text") {
    if (
      apiSettings["websimApiRadio"] === true ||
      apiSettings["vercelApiRadio"] === true
    ) {
      console.log("🔘 Text provider: websim (via websimApiRadio)");
      return "websim";
    }
  } else if (
    apiSettings[`websim${typeCapitalized}Radio`] === true ||
    apiSettings[`vercel${typeCapitalized}Radio`] === true
  ) {
    console.log(`🔘 ${apiType} provider: websim`);
    return "websim";
  }

  if (apiSettings[`paid${typeCapitalized}ApiRadio`] === true) {
    console.log(`🔘 ${apiType} provider: paid`);
    return "paid";
  } else if (apiSettings[`free${typeCapitalized}ApiRadio`] === true) {
    console.log(`🔘 ${apiType} provider: free`);
    return "free";
  }

  console.log(`🔘 ${apiType} provider: websim (default fallback)`);
  return "websim"; // default fallback
}

function isTrustedApiSettingsOrigin(origin) {
  if (!origin) return false;
  if (origin === window.location.origin || origin === "null") return true;

  const trustedOrigins = new Set([
    "https://api-caddeltai.vercel.app",
    "https://api.smdeltart.com",
    "https://api.caddeltai.com",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);

  return trustedOrigins.has(origin);
}

function cacheIncomingApiSettings(data) {
  if (!data || typeof data !== "object") return;

  const now = new Date().toISOString();
  const mergeAndSave = (key) => {
    let current = {};
    try {
      current = JSON.parse(localStorage.getItem(key) || "{}");
    } catch (_) {
      current = {};
    }
    localStorage.setItem(
      key,
      JSON.stringify({
        ...current,
        ...data,
        lastSaved: now,
      }),
    );
  };

  // Keep compatibility chain aligned across older/newer consumers.
  mergeAndSave("smdeltartApiSettings");
  mergeAndSave("cadAiApiSettings");
  mergeAndSave("smartApiSettings");
}

// Helper function to get API credentials based on provider selection
function getApiCredentials(apiSettings, apiType, providerType) {
  if (providerType === "websim") {
    return { provider: "websim", apiKey: null };
  }

  const typeCapitalized = apiType.charAt(0).toUpperCase() + apiType.slice(1);

  if (providerType === "paid") {
    const selectKey = `paid${typeCapitalized}Api`;
    const keyKey = `paid${typeCapitalized}ApiKey`;
    const selectedProvider = apiSettings[selectKey];
    const rawKey = apiSettings[keyKey];
    // Decrypt API key if encrypted
    const apiKey = decryptApiKey(rawKey);

    return { provider: selectedProvider, apiKey: apiKey };
  } else if (providerType === "free") {
    const selectKey = `free${typeCapitalized}Api`;
    const keyKey = `free${typeCapitalized}ApiKey`;
    const selectedProvider = apiSettings[selectKey];
    const rawKey = apiSettings[keyKey];
    // Decrypt API key if encrypted
    const apiKey = decryptApiKey(rawKey);

    return { provider: selectedProvider, apiKey: apiKey };
  }

  return { provider: null, apiKey: null };
}

// --- Helper: Get model from Widget Settings, SmartAIModels or fallback ---
function getModelForProvider(category, provider) {
  // Helper to read from both localStorage keys
  const getSettings = () => {
    try {
      // Try smdeltartApiSettings first (primary, from api-settings)
      const smdeltart = localStorage.getItem("smdeltartApiSettings");
      if (smdeltart) {
        return JSON.parse(smdeltart);
      }
      // Fallback to legacy cadAiApiSettings
      const cadAi = localStorage.getItem("cadAiApiSettings");
      if (cadAi) {
        return JSON.parse(cadAi);
      }
    } catch (e) {
      console.warn("⚠️ Error reading settings:", e);
    }
    return {};
  };

  // 0. FIRST: Special handling for Ollama - always use local model name
  if (provider === "ollama") {
    const settings = getSettings();
    if (settings.ollamaModel) {
      console.log(
        `🦙 Using Ollama model from settings: ${settings.ollamaModel}`,
      );
      return settings.ollamaModel;
    }
    // Fallback for Ollama
    console.log("🦙 Using default Ollama model: llama3.1:latest");
    return "llama3.1:latest";
  }

  // 1. PRIORITY: Check widget settings directly for user-selected model (most accurate)
  const widgetSettings = getSettings();

  if (
    category === "text" &&
    (provider === "openai" || provider.startsWith("openai")) &&
    widgetSettings.openaiTextModel
  ) {
    console.log(
      `🎯 Using widget-selected text model: ${widgetSettings.openaiTextModel}`,
    );
    return widgetSettings.openaiTextModel;
  }
  if (
    category === "image" &&
    (provider === "openai" ||
      provider === "openai-dalle" ||
      provider === "openai-image") &&
    widgetSettings.openaiImageModel
  ) {
    console.log(
      `🎯 Using widget-selected image model: ${widgetSettings.openaiImageModel}`,
    );
    return widgetSettings.openaiImageModel;
  }
  if (
    category === "tts" &&
    (provider === "openai" || provider === "openai-tts") &&
    widgetSettings.openaiTtsModel
  ) {
    console.log(
      `🎯 Using widget-selected TTS model: ${widgetSettings.openaiTtsModel}`,
    );
    return widgetSettings.openaiTtsModel;
  }
  if (
    category === "video" &&
    provider === "openai-sora" &&
    widgetSettings.openaiVideoModel
  ) {
    console.log(
      `🎯 Using widget-selected video model: ${widgetSettings.openaiVideoModel}`,
    );
    return widgetSettings.openaiVideoModel;
  }

  // 2. Fallback: Use SmartWidgetSync if available (reads from smdeltartPreferences)
  if (widgetSync) {
    const model = widgetSync.getModel(category, provider);
    if (model) {
      console.log(`🔄 [sync] Using model: ${provider} → ${model}`);
      return model;
    }
  }

  // 3. Try SmartAIModels library
  if (typeof SmartAIModels !== "undefined") {
    const model = SmartAIModels.getDefault(category, provider);
    if (model) {
      console.log(`🤖 Using SmartAIModels: ${provider} → ${model}`);
      return model;
    }
  }

  // 4. FOURTH: Fallback defaults if nothing else available
  const fallbacks = {
    openai: "gpt-4o",
    anthropic: "claude-sonnet-4-20250514",
    google: "gemini-2.0-flash",
    groq: "llama-3.3-70b-versatile",
    deepseek: "deepseek-chat",
    ollama: "llama3.1:latest", // Local Ollama default
  };
  console.warn(`⚠️ Using fallback model for ${provider}`);
  return fallbacks[provider] || "gpt-4o";
}

// --- AI Provider Status Display ---
function refreshProviderStatus() {
  updateAiLabProviderDisplay();
}

function updateAiLabProviderDisplay() {
  const settings = loadApiSettings();
  const legacySettings = convertApiSettingsToLegacyFormat(settings);
  const apiStatus = getApiStatus(); // Get combined settings + test status

  console.log("🔄 Refreshing AI Provider Status...");
  console.log("📊 Current Settings:", {
    activeTextProvider: settings?.activeTextProvider,
    activeImageProvider: settings?.activeImageProvider,
    activeTtsProvider: settings?.activeTtsProvider,
    paidTextApi: settings?.paidTextApi,
    freeTextApi: settings?.freeTextApi,
    paidImageApi: settings?.paidImageApi,
    freeImageApi: settings?.freeImageApi,
    hasPaidTextKey: !!settings?.paidTextApiKey,
    hasFreeTextKey: !!settings?.freeTextApiKey,
    hasPaidImageKey: !!settings?.paidImageApiKey,
    hasExternalTtsKey: !!settings?.externalTtsApiKey,
  });
  console.log("🧪 API Validation Status:", apiStatus);

  // Text Provider
  const textStatus = document.getElementById("textProviderStatus");
  if (textStatus) {
    const textProvider =
      legacySettings?.text?.paidApi ||
      legacySettings?.text?.freeApi ||
      "not configured";
    const textModel =
      textProvider === "not configured"
        ? ""
        : getModelForProvider("text", textProvider);
    // Consider both having a key AND being validated as "configured"
    const isConfigured = apiStatus.text.configured || apiStatus.text.validated;
    const isValidated = apiStatus.text.validated;

    // Format model name for display (shorten if needed)
    const displayModel = textModel
      ? ` (${textModel.replace("gpt-", "").replace("claude-", "").replace("-latest", "")})`
      : "";
    const validatedBadge = isValidated ? " ✓" : "";

    console.log(
      `%c📝 Text: ${textProvider}${displayModel}${isValidated ? " [VALIDATED]" : ""}`,
      "color: #22c55e; font-weight: bold;",
    );

    textStatus.className = `ai-provider-status-item ${isConfigured ? "" : "not-configured"}`;
    textStatus.innerHTML = `
            <span class="status-icon">📝</span>
            <span class="status-value">${textProvider}${displayModel}${validatedBadge}</span>
        `;
  }

  // Image Provider
  const imageStatus = document.getElementById("imageProviderStatus");
  if (imageStatus) {
    const imageProvider =
      legacySettings?.image?.paidApi ||
      legacySettings?.image?.freeApi ||
      "not configured";
    const imageModel =
      imageProvider === "not configured"
        ? ""
        : getModelForProvider("image", imageProvider);
    const isConfigured =
      apiStatus.image.configured || apiStatus.image.validated;
    const isValidated = apiStatus.image.validated;

    // Format model name for display (shorten if needed)
    const displayModel = imageModel
      ? ` (${imageModel.replace("dall-e-", "").replace("stable-diffusion-", "sd-")})`
      : "";
    const validatedBadge = isValidated ? " ✓" : "";

    console.log(
      `%c🖼️ Image: ${imageProvider}${displayModel}${isValidated ? " [VALIDATED]" : ""}`,
      "color: #22c55e; font-weight: bold;",
    );

    imageStatus.className = `ai-provider-status-item ${isConfigured ? "" : "not-configured"}`;
    imageStatus.innerHTML = `
            <span class="status-icon">🖼️</span>
            <span class="status-value">${imageProvider}${displayModel}${validatedBadge}</span>
        `;
  }

  // Video Provider - show/hide video section based on configuration
  const videoStatus = document.getElementById("videoProviderStatus");
  const videoSection = document.getElementById("aiVideoSection");
  if (videoStatus) {
    const videoProvider =
      legacySettings?.video?.paidApi ||
      legacySettings?.video?.freeApi ||
      "not configured";
    const isConfigured =
      apiStatus.video.configured || apiStatus.video.validated;
    const isValidated = apiStatus.video.validated;
    const validatedBadge = isValidated ? " ✓" : "";

    console.log(
      `🎬 Video: ${videoProvider} (configured: ${isConfigured ? "✅" : "❌"}, validated: ${isValidated ? "✅" : "❌"})`,
    );

    videoStatus.className = `ai-provider-status-item ${isConfigured ? "" : "not-configured"}`;
    videoStatus.innerHTML = `
            <span class="status-icon">🎬</span>
            <span class="status-value">${videoProvider}${validatedBadge}</span>
        `;

    // Show video section only if configured or validated
    if (videoSection) {
      videoSection.style.display =
        videoProvider !== "not configured" && isConfigured ? "flex" : "none";
    }
  }

  // STT Provider (Speech-to-Text) - in STTTS Lab
  const sttStatus = document.getElementById("sttProviderStatus");
  if (sttStatus) {
    const useExternalStt =
      settings?.externalSttApiRadio === true ||
      settings?.activeSttProvider === "external";
    const sttProvider = useExternalStt
      ? settings?.externalSttApi || "not configured"
      : "browser";
    const hasKey = sttProvider === "browser" || !!settings?.externalSttApiKey;

    console.log(`🎤 STT: ${sttProvider} (key: ${hasKey ? "✅" : "❌"})`);

    sttStatus.className = `ai-provider-status-item ${hasKey ? "" : "not-configured"}`;
    sttStatus.innerHTML = `
            <span class="status-icon">🎤</span>
            <span class="status-value">${sttProvider}</span>
        `;
  }

  // TTS Provider - in STTTS Lab
  const ttsStatus = document.getElementById("ttsProviderStatus");
  if (ttsStatus) {
    const ttsProvider = settings?.externalTtsApi || "browser";
    const isConfigured = apiStatus.tts.configured || apiStatus.tts.validated;
    const isValidated = apiStatus.tts.validated;
    const validatedBadge = isValidated ? " ✓" : "";

    console.log(
      `🔊 TTS: ${ttsProvider} (configured: ${isConfigured ? "✅" : "❌"}, validated: ${isValidated ? "✅" : "❌"})`,
    );

    ttsStatus.className = `ai-provider-status-item ${isConfigured ? "" : "not-configured"}`;
    ttsStatus.innerHTML = `
            <span class="status-icon">🔊</span>
            <span class="status-value">${ttsProvider}${validatedBadge}</span>
        `;

    // Update TTS voice dropdown based on provider
    updateTtsVoiceOptions(ttsProvider);
  }

  updatePromptStudioProviderBadge();
  updateTranslationProviderHint();
  updateImageReferenceSupportHint();
  console.log("✅ AI Provider Status updated");
}

const _clipboardElevenLabsVoiceIds = new Map();

async function _loadClipboardElevenLabsVoices(voiceSelect, settings) {
  _clipboardElevenLabsVoiceIds.clear();
  const key = decryptApiKey(settings?.externalTtsApiKey || "");
  if (!key) {
    voiceSelect.innerHTML = '<option value="" disabled selected>Unlock API Settings to load voices</option>';
    return;
  }
  try {
    const response = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": key },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    voiceSelect.innerHTML = "";
    (data.voices || []).forEach((voice, index) => {
      const reference = `local-voice-${index + 1}`;
      _clipboardElevenLabsVoiceIds.set(reference, voice.voice_id);
      const option = document.createElement("option");
      option.value = reference;
      option.textContent = `${voice.name || "Voice"}${voice.category && voice.category !== "premade" ? ` (${voice.category})` : ""}`;
      voiceSelect.appendChild(option);
    });
    if (!voiceSelect.options.length) {
      voiceSelect.innerHTML = '<option value="" disabled selected>No voices available</option>';
    }
  } catch (error) {
    voiceSelect.innerHTML = '<option value="" disabled selected>Voice list unavailable</option>';
    console.warn("Could not load Local BYOK ElevenLabs voices:", error.message);
  }
}

// --- Helper: Update TTS Voice Options based on provider ---
function updateTtsVoiceOptions(provider) {
  const voiceSelect = document.getElementById("ttsVoice");
  if (!voiceSelect) return;

  // Clear existing options
  voiceSelect.innerHTML = "";

  if (provider === "elevenlabs") {
    const settings = loadApiSettings();
    if (getProviderMode(settings) === "proxy") {
      const option = document.createElement("option");
      option.value = "server-default";
      option.textContent = "Server default";
      voiceSelect.appendChild(option);
    } else {
      voiceSelect.innerHTML = '<option value="" disabled selected>Loading account voices…</option>';
      void _loadClipboardElevenLabsVoices(voiceSelect, settings);
    }
    return;
  }

  // Define voices per provider
  const voiceOptions = {
    browser: [], // Will be populated from speechSynthesis
    "openai-tts": [
      { value: "alloy", label: "Alloy (Neutral)" },
      { value: "echo", label: "Echo (Male)" },
      { value: "fable", label: "Fable (British)" },
      { value: "onyx", label: "Onyx (Deep Male)" },
      { value: "nova", label: "Nova (Female)" },
      { value: "shimmer", label: "Shimmer (Female)" },
    ],
    elevenlabs: [
      { value: "rachel", label: "Rachel (Calm Female)" },
      { value: "drew", label: "Drew (News Male)" },
      { value: "clyde", label: "Clyde (War Veteran)" },
      { value: "paul", label: "Paul (News Male)" },
      { value: "domi", label: "Domi (Assertive Female)" },
      { value: "dave", label: "Dave (British Conversational)" },
      { value: "fin", label: "Fin (Irish Male)" },
      { value: "sarah", label: "Sarah (Soft News Female)" },
      { value: "antoni", label: "Antoni (Well Rounded Male)" },
      { value: "thomas", label: "Thomas (Calm Male)" },
    ],
    "edge-tts": [
      { value: "en-US-AriaNeural", label: "Aria (US Female)" },
      { value: "en-US-GuyNeural", label: "Guy (US Male)" },
      { value: "en-GB-SoniaNeural", label: "Sonia (UK Female)" },
      { value: "en-GB-RyanNeural", label: "Ryan (UK Male)" },
      { value: "fr-FR-DeniseNeural", label: "Denise (FR Female)" },
      { value: "fr-FR-HenriNeural", label: "Henri (FR Male)" },
      { value: "de-DE-KatjaNeural", label: "Katja (DE Female)" },
      { value: "de-DE-ConradNeural", label: "Conrad (DE Male)" },
      { value: "es-ES-ElviraNeural", label: "Elvira (ES Female)" },
      { value: "es-ES-AlvaroNeural", label: "Alvaro (ES Male)" },
      { value: "nl-NL-ColetteNeural", label: "Colette (NL Female)" },
      { value: "nl-NL-MaartenNeural", label: "Maarten (NL Male)" },
    ],
    "azure-tts": [
      { value: "en-US-JennyNeural", label: "Jenny (US Female)" },
      { value: "en-US-GuyNeural", label: "Guy (US Male)" },
      { value: "en-GB-SoniaNeural", label: "Sonia (UK Female)" },
      { value: "fr-FR-DeniseNeural", label: "Denise (FR Female)" },
      { value: "de-DE-KatjaNeural", label: "Katja (DE Female)" },
    ],
    "google-tts": [
      { value: "en-US-Standard-A", label: "US Female A" },
      { value: "en-US-Standard-B", label: "US Male B" },
      { value: "en-GB-Standard-A", label: "UK Female A" },
      { value: "fr-FR-Standard-A", label: "FR Female A" },
      { value: "de-DE-Standard-A", label: "DE Female A" },
    ],
  };

  // For browser TTS, populate from speechSynthesis
  if (provider === "browser" || provider === "speechsynthesis" || !provider) {
    const populateBrowserVoices = () => {
      const voices = speechSynthesis.getVoices();
      voiceSelect.innerHTML = "";

      if (voices.length === 0) {
        voiceSelect.innerHTML = '<option value="">No voices available</option>';
        return;
      }

      // Group by language
      const grouped = {};
      voices.forEach((voice) => {
        const lang = voice.lang.split("-")[0].toUpperCase();
        if (!grouped[lang]) grouped[lang] = [];
        grouped[lang].push(voice);
      });

      // Add options grouped by language
      Object.keys(grouped)
        .sort()
        .forEach((lang) => {
          const optgroup = document.createElement("optgroup");
          optgroup.label = lang;
          grouped[lang].forEach((voice) => {
            const option = document.createElement("option");
            option.value = voice.name;
            option.textContent = `${voice.name}${voice.localService ? " (Local)" : ""}`;
            optgroup.appendChild(option);
          });
          voiceSelect.appendChild(optgroup);
        });

      console.log(
        `%c🔊 Browser voices loaded: ${voices.length}`,
        "color: #22c55e;",
      );
    };

    // Load voices (may be async)
    if (speechSynthesis.getVoices().length > 0) {
      populateBrowserVoices();
    } else {
      speechSynthesis.addEventListener("voiceschanged", populateBrowserVoices, {
        once: true,
      });
      // Fallback
      setTimeout(() => {
        if (voiceSelect.options.length <= 1) populateBrowserVoices();
      }, 500);
    }
  } else {
    // Use predefined voices for external providers
    const voices = voiceOptions[provider] || voiceOptions["openai-tts"];
    voices.forEach((v) => {
      const option = document.createElement("option");
      option.value = v.value;
      option.textContent = v.label;
      voiceSelect.appendChild(option);
    });
    console.log(
      `%c🔊 ${provider} voices loaded: ${voices.length}`,
      "color: #22c55e;",
    );
  }
}

// --- Helper: Fetch from external AI provider ---
async function fetchTextAIExternal({ provider, apiKey, prompt, systemPrompt }) {
  let url = "";
  let headers = {};
  let body = {};
  let responseParser = "openai"; // default parser type

  const resolveOpenAiModelId = (model) => {
    const raw = String(model || "").trim();
    const key = raw.toLowerCase();
    const aliases = {
      "gpt-5.6 luna": "gpt-5.5",
      "gpt-5.6-luna": "gpt-5.5",
      "gpt-5.6 sol": "gpt-5.5",
      "gpt-5.6-sol": "gpt-5.5",
      // Common typo seen in logs/user input.
      "ghatgpt-5.3-codex": "gpt-5.3-codex",
    };
    return aliases[key] || raw;
  };

  const rawSettings = loadApiSettings();
  const providerMode = getProviderMode(rawSettings);

  // In Secure Proxy mode, route supported providers through the common
  // widgets bridge so the token remains tab/session-scoped.
  if (
    providerMode === "proxy" &&
    (provider === "openai" || provider === "moonshot" || provider === "kimi")
  ) {
    const isMoonshot = provider === "moonshot" || provider === "kimi";
    const bridge = window.SmartApiSettingsBridge;
    const endpoint = bridge
      ? bridge.proxyUrl(
          isMoonshot ? "/api/moonshot-chat" : "/api/openai-chat",
        )
      : isMoonshot
        ? "/api/moonshot-chat"
        : "/api/openai-chat";
    const model = isMoonshot
      ? rawSettings?.moonshotTextModel ||
        rawSettings?.moonshotModel ||
        rawSettings?.kimiModel ||
        "kimi-k3"
      : resolveOpenAiModelId(
          getModelForProvider("text", "openai") ||
            rawSettings?.openaiTextModel ||
            "gpt-4o-mini",
        );

    const proxyHeaders = bridge
      ? bridge.proxyHeaders({ "Content-Type": "application/json" })
      : { "Content-Type": "application/json" };

    const response = await fetch(endpoint, {
      method: "POST",
      headers: proxyHeaders,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
        ...(isMoonshot
          ? { max_tokens: 1200 }
          : { max_completion_tokens: 1200 }),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `${isMoonshot ? "moonshot" : "openai"} proxy failed (${
          response.status
        }) ${errorText}`,
      );
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || "";
  }

  // Provider configurations - models loaded from SmartAIModels
  const providerConfigs = {
    // OpenAI-compatible APIs (same response format)
    openai: {
      url: "https://api.openai.com/v1/chat/completions",
      model: resolveOpenAiModelId(getModelForProvider("text", "openai")),
      auth: "bearer",
    },
    moonshot: {
      url: "https://api.moonshot.ai/v1/chat/completions",
      model:
        rawSettings?.moonshotTextModel ||
        rawSettings?.moonshotModel ||
        rawSettings?.kimiModel ||
        "kimi-k3",
      auth: "bearer",
    },
    kimi: {
      url: "https://api.moonshot.ai/v1/chat/completions",
      model:
        rawSettings?.moonshotTextModel ||
        rawSettings?.moonshotModel ||
        rawSettings?.kimiModel ||
        "kimi-k3",
      auth: "bearer",
    },
    groq: {
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: getModelForProvider("text", "groq"),
      auth: "bearer",
    },
    deepseek: {
      url: "https://api.deepseek.com/v1/chat/completions",
      model: getModelForProvider("text", "deepseek"),
      auth: "bearer",
    },
    xai: {
      url: "https://api.x.ai/v1/chat/completions",
      model: getModelForProvider("text", "xai"),
      auth: "bearer",
    },
    mistral: {
      url: "https://api.mistral.ai/v1/chat/completions",
      model: getModelForProvider("text", "mistral"),
      auth: "bearer",
    },
    "together-ai": {
      url: "https://api.together.xyz/v1/chat/completions",
      model: getModelForProvider("text", "together-ai"),
      auth: "bearer",
    },
    "fireworks-ai": {
      url: "https://api.fireworks.ai/inference/v1/chat/completions",
      model: getModelForProvider("text", "fireworks-ai"),
      auth: "bearer",
    },
    sambanova: {
      url: "https://api.sambanova.ai/v1/chat/completions",
      model: getModelForProvider("text", "sambanova"),
      auth: "bearer",
    },
    cerebras: {
      url: "https://api.cerebras.ai/v1/chat/completions",
      model: getModelForProvider("text", "cerebras"),
      auth: "bearer",
    },
    // Anthropic (different format)
    anthropic: {
      url: "https://api.anthropic.com/v1/messages",
      model: getModelForProvider("text", "anthropic"),
      auth: "anthropic",
      parser: "anthropic",
    },
    // Google (different format)
    google: {
      url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent",
      auth: "google",
      parser: "google",
    },
    // Cohere (different format)
    cohere: {
      url: "https://api.cohere.ai/v1/chat",
      model: getModelForProvider("text", "cohere"),
      auth: "cohere",
      parser: "cohere",
    },
    // HuggingFace (different format)
    huggingface: {
      url: "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.2",
      auth: "bearer",
      parser: "huggingface",
    },
    // Local Ollama (uses chat API)
    ollama: {
      url: "http://127.0.0.1:11434/api/chat",
      model: getModelForProvider("text", "ollama"),
      auth: "none",
      parser: "ollama",
    },
  };

  const config = providerConfigs[provider];
  if (!config) {
    console.warn(
      `Unknown provider: ${provider}, falling back to OpenAI format`,
    );
    // Try as OpenAI-compatible API
    url = `https://api.${provider}.com/v1/chat/completions`;
    headers = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    };
    body = {
      model: "default",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ],
    };
    responseParser = "openai";
  } else {
    url = config.url;
    responseParser = config.parser || "openai";

    // Set headers based on auth type
    if (config.auth === "bearer") {
      headers = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      };
    } else if (config.auth === "anthropic") {
      headers = {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
      };
    } else if (config.auth === "google") {
      url = `${config.url}?key=${apiKey}`;
      headers = { "Content-Type": "application/json" };
    } else if (config.auth === "cohere") {
      headers = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      };
    } else if (config.auth === "none") {
      headers = { "Content-Type": "application/json" };
    }

    // Set body based on parser type
    if (responseParser === "openai") {
      body = {
        model: config.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
      };
    } else if (responseParser === "anthropic") {
      body = {
        model: config.model,
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: "user", content: prompt }],
      };
    } else if (responseParser === "google") {
      body = {
        contents: [{ parts: [{ text: `${systemPrompt}\n\n${prompt}` }] }],
      };
    } else if (responseParser === "cohere") {
      body = {
        model: config.model,
        message: prompt,
        preamble: systemPrompt,
      };
    } else if (responseParser === "huggingface") {
      body = { inputs: `${systemPrompt}\n\nUser: ${prompt}\nAssistant:` };
    } else if (responseParser === "ollama") {
      // Ollama chat API format
      body = {
        model: config.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
        stream: false,
      };
    }
  }

  console.log(`🔄 Calling ${provider} API...`, { url, model: body?.model });
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    console.error(`❌ ${provider} API error:`, response.status, errorText);
    throw new Error(`${provider} API call failed (${response.status})`);
  }

  const data = await response.json();
  console.log(`✅ ${provider} response received`);

  // Parse response based on provider format
  if (responseParser === "openai") {
    return data.choices?.[0]?.message?.content || "";
  } else if (responseParser === "anthropic") {
    return data.content?.[0]?.text || "";
  } else if (responseParser === "google") {
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
  } else if (responseParser === "cohere") {
    return data.text || "";
  } else if (responseParser === "huggingface") {
    const generated = data[0]?.generated_text || "";
    // Extract assistant response from HuggingFace output
    const assistantMatch = generated.match(/Assistant:([\s\S]*)/);
    return assistantMatch ? assistantMatch[1].trim() : generated;
  } else if (responseParser === "ollama") {
    // Ollama chat API returns message.content
    return data.message?.content || data.response || "";
  }
  return "";
}

const OPENAI_IMAGE_PROVIDERS = new Set([
  "openai",
  "openai-dalle",
  "openai-image",
]);
const OPENAI_REFERENCE_IMAGE_MODELS = new Set([
  "gpt-image-2",
  "gpt-image-1.5",
  "gpt-image-1",
  "gpt-image-1-mini",
  "chatgpt-image-latest",
]);
const OPENAI_INPUT_FIDELITY_MODELS = new Set([
  "gpt-image-1.5",
  "gpt-image-1",
  "gpt-image-1-mini",
  "chatgpt-image-latest",
]);
const OPENAI_REFERENCE_MAX_BYTES = 20 * 1024 * 1024;
const OPENAI_PROXY_REFERENCE_MAX_CHARS = 3_200_000;

function isOpenAIImageProvider(provider) {
  return OPENAI_IMAGE_PROVIDERS.has(
    String(provider || "")
      .trim()
      .toLowerCase(),
  );
}

function supportsOpenAIReferenceImages(model) {
  return OPENAI_REFERENCE_IMAGE_MODELS.has(String(model || "").trim());
}

function getSelectedOpenAIImageModel(provider, rawSettings = loadApiSettings()) {
  const selected =
    document.getElementById("openaiImageModel")?.value ||
    rawSettings?.openaiImageModel ||
    getModelForProvider("image", provider);
  const model = String(selected || "").trim();
  return /^(?:gpt-image-|chatgpt-image-latest|dall-e-)/.test(model)
    ? model
    : "gpt-image-2";
}

function getOpenAIImageSize(aspectRatio) {
  if (["16:9", "2:1", "3:2", "4:3"].includes(aspectRatio)) {
    return "1536x1024";
  }
  if (["9:16", "3:4"].includes(aspectRatio)) {
    return "1024x1536";
  }
  return "1024x1024";
}

function getOpenAIImageQuality() {
  const selected = aiQualityLevel?.value || aiResolution?.value || "auto";
  return (
    {
      standard: "medium",
      hd: "high",
      ultra: "high",
      "4k": "high",
      "8k": "high",
      low: "low",
      medium: "medium",
      high: "high",
      auto: "auto",
    }[selected] || "auto"
  );
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not encode reference image."));
    reader.readAsDataURL(blob);
  });
}

function rasterizeImageBlobForOpenAI(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth || image.width;
        canvas.height = image.naturalHeight || image.height;
        const context = canvas.getContext("2d");
        if (!context || !canvas.width || !canvas.height) {
          throw new Error("Reference image has no drawable dimensions.");
        }
        context.drawImage(image, 0, 0);
        canvas.toBlob(
          (pngBlob) => {
            URL.revokeObjectURL(objectUrl);
            if (pngBlob) resolve(pngBlob);
            else reject(new Error("Could not convert reference image to PNG."));
          },
          "image/png",
          1,
        );
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Reference image could not be decoded."));
    };
    image.src = objectUrl;
  });
}

async function getOpenAIReferenceBlob(source, index) {
  let response;
  try {
    response = await fetch(source);
  } catch {
    throw new Error(
      `Reference ${index + 1} could not be read. Upload the image locally if its host blocks browser access.`,
    );
  }
  if (!response.ok) {
    throw new Error(
      `Reference ${index + 1} could not be loaded (HTTP ${response.status}).`,
    );
  }

  let blob = await response.blob();
  const mimeType = String(blob.type || "").split(";")[0].toLowerCase();
  const accepted = new Set(["image/png", "image/jpeg", "image/webp"]);
  if (!accepted.has(mimeType)) {
    if (!mimeType.startsWith("image/")) {
      throw new Error(`Reference ${index + 1} is not an image.`);
    }
    blob = await rasterizeImageBlobForOpenAI(blob);
  }
  if (blob.size > OPENAI_REFERENCE_MAX_BYTES) {
    throw new Error(
      `Reference ${index + 1} exceeds the 20 MB OpenAI input limit.`,
    );
  }
  return blob;
}

function getOpenAIReferenceFilename(blob, index) {
  const extension = { "image/jpeg": "jpg", "image/webp": "webp" }[blob.type] || "png";
  return `reference-${index + 1}.${extension}`;
}

async function buildOpenAIEditFormData({
  referenceImages,
  model,
  prompt,
  size,
  quality,
}) {
  const formData = new FormData();
  const limitedReferences = referenceImages.slice(0, MAX_AI_REFERENCE_IMAGES);
  for (let index = 0; index < limitedReferences.length; index += 1) {
    const blob = await getOpenAIReferenceBlob(limitedReferences[index], index);
    formData.append("image[]", blob, getOpenAIReferenceFilename(blob, index));
  }
  formData.append("model", model);
  formData.append("prompt", prompt);
  formData.append("n", "1");
  formData.append("size", size);
  formData.append("quality", quality);
  formData.append("output_format", "png");
  if (OPENAI_INPUT_FIDELITY_MODELS.has(model)) formData.append("input_fidelity", "high");
  return formData;
}

async function buildOpenAIProxyReferences(referenceImages) {
  const images = [];
  let totalCharacters = 0;
  const limitedReferences = referenceImages.slice(0, MAX_AI_REFERENCE_IMAGES);
  for (let index = 0; index < limitedReferences.length; index += 1) {
    const source = String(limitedReferences[index] || "").trim();
    let imageUrl = source;
    if (!/^https:\/\//i.test(source)) {
      const blob = await getOpenAIReferenceBlob(source, index);
      imageUrl = await blobToDataUrl(blob);
    }
    totalCharacters += imageUrl.length;
    if (totalCharacters > OPENAI_PROXY_REFERENCE_MAX_CHARS) {
      throw new Error(
        "Secure Proxy references are too large. Use smaller images (about 2.4 MB total) or switch to BYOK.",
      );
    }
    images.push({ image_url: imageUrl });
  }
  return images;
}

function getOpenAIImageResultUrl(data) {
  const first = data?.data?.[0] || {};
  if (first.b64_json) {
    return `data:image/${data?.output_format || "png"};base64,${first.b64_json}`;
  }
  return first.url || "";
}

// --- Helper: Fetch from external image AI provider ---
async function fetchImageAIExternal({
  provider,
  apiKey,
  prompt,
  aspectRatio,
  referenceImages = [],
}) {
  // Get model info from SmartAIModels if available
  const modelInfo = window.SmartAIModels?.image?.[provider];
  const modelName = modelInfo?.model || "default";
  console.log(`🎨 Calling ${provider} Image API (model: ${modelName})...`);

  // Size mapping for different aspect ratios and resolutions
  const resolutionMultiplier = {
    standard: 1,
    hd: 2,
    "4k": 4,
    "8k": 8,
  };
  const resolution = aiResolution?.value || "standard";
  const resMult = resolutionMultiplier[resolution] || 1;

  const sizeMap = {
    "1:1": {
      dalle: "1024x1024",
      stability: "1024x1024",
      base: { w: 1024, h: 1024 },
    },
    "16:9": {
      dalle: "1792x1024",
      stability: "1344x768",
      base: { w: 1792, h: 1024 },
    },
    "9:16": {
      dalle: "1024x1792",
      stability: "768x1344",
      base: { w: 1024, h: 1792 },
    },
    "2:1": {
      dalle: "1792x1024",
      stability: "1536x768",
      base: { w: 2048, h: 1024 },
    },
    "4:3": {
      dalle: "1024x1024",
      stability: "1152x896",
      base: { w: 1024, h: 768 },
    },
    "3:2": {
      dalle: "1792x1024",
      stability: "1344x896",
      base: { w: 1536, h: 1024 },
    },
    "3:4": {
      dalle: "1024x1024",
      stability: "896x1152",
      base: { w: 768, h: 1024 },
    },
  };
  const sizes = sizeMap[aspectRatio] || sizeMap["1:1"];

  // Calculate actual resolution based on selected quality
  const baseSize = sizes.base || { w: 1024, h: 1024 };
  const actualWidth = Math.min(baseSize.w * resMult, 8192);
  const actualHeight = Math.min(baseSize.h * resMult, 8192);
  console.log(`🎨 Resolution: ${resolution} (${actualWidth}x${actualHeight})`);

  // Override sizes for high-res providers that support it
  if (resMult > 1) {
    sizes.pollinations = `${actualWidth}x${actualHeight}`;
    sizes.stability = `${Math.min(actualWidth, 2048)}x${Math.min(actualHeight, 2048)}`; // Stability max 2048
  }

  if (isOpenAIImageProvider(provider)) {
    const rawSettings = loadApiSettings();
    const providerMode = getProviderMode(rawSettings);
    const imageModel = getSelectedOpenAIImageModel(provider, rawSettings);
    const hasReferences = referenceImages.length > 0;
    const openAIImageSize = getOpenAIImageSize(aspectRatio);
    const openAIImageQuality = getOpenAIImageQuality();

    if (hasReferences && !supportsOpenAIReferenceImages(imageModel)) {
      throw new Error(
        `The selected OpenAI model "${imageModel}" does not accept reference images. Select gpt-image-2, gpt-image-1.5, gpt-image-1, or gpt-image-1-mini.`,
      );
    }

    if (providerMode === "proxy") {
      const proxyBase = String(rawSettings?.proxyBaseUrl || "").trim();
      const proxyToken = String(rawSettings?.smrtProxyToken || "").trim();
      const endpoint = proxyBase
        ? `${proxyBase.replace(/\/$/, "")}/api/openai-image`
        : "/api/openai-image";
      const proxyHeaders = { "Content-Type": "application/json" };
      if (proxyToken) proxyHeaders["x-smrt-token"] = proxyToken;

      const requestBody = {
        prompt,
        model: imageModel,
        n: 1,
        size: imageModel === "dall-e-2" ? "512x512" : openAIImageSize,
      };
      if (imageModel.startsWith("gpt-image") || imageModel === "chatgpt-image-latest") {
        requestBody.quality = openAIImageQuality;
        requestBody.output_format = "png";
      }
      if (hasReferences) {
        requestBody.images = await buildOpenAIProxyReferences(referenceImages);
        if (OPENAI_INPUT_FIDELITY_MODELS.has(imageModel)) requestBody.input_fidelity = "high";
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: proxyHeaders,
        body: JSON.stringify(requestBody),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const errorText = errorData?.error || (await response.text().catch(() => ""));
        throw new Error(
          `OpenAI image proxy failed (${response.status})${errorText ? `: ${errorText}` : ""}`,
        );
      }
      const imageUrl = getOpenAIImageResultUrl(await response.json());
      if (imageUrl) return imageUrl;
      throw new Error("OpenAI image proxy returned no image payload.");
    }

    if (hasReferences) {
      const formData = await buildOpenAIEditFormData({
        referenceImages,
        model: imageModel,
        prompt,
        size: openAIImageSize,
        quality: openAIImageQuality,
      });
      const response = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: formData,
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const errorText =
          errorData?.error?.message ||
          errorData?.error ||
          (await response.text().catch(() => ""));
        throw new Error(
          `OpenAI image edit failed (${response.status})${errorText ? `: ${errorText}` : ""}`,
        );
      }
      const imageUrl = getOpenAIImageResultUrl(await response.json());
      if (imageUrl) return imageUrl;
      throw new Error("OpenAI image edit returned no image payload.");
    }

    const requestBody = {
      model: imageModel,
      prompt,
      n: 1,
      size:
        imageModel === "dall-e-2"
          ? "512x512"
          : imageModel === "dall-e-3"
            ? sizes.dalle
            : openAIImageSize,
    };
    if (imageModel.startsWith("gpt-image") || imageModel === "chatgpt-image-latest") {
      requestBody.quality = openAIImageQuality;
      requestBody.output_format = "png";
    } else {
      requestBody.quality = "standard";
      requestBody.response_format = "b64_json";
    }

    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      const errorText =
        errorData?.error?.message ||
        errorData?.error ||
        (await response.text().catch(() => ""));
      throw new Error(
        `OpenAI image generation failed (${response.status})${errorText ? `: ${errorText}` : ""}`,
      );
    }
    return getOpenAIImageResultUrl(await response.json());
  } else if (provider === "stable-diffusion" || provider === "stability") {
    const url =
      "https://api.stability.ai/v1/generation/stable-diffusion-xl-1024-v1-0/text-to-image";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        text_prompts: [{ text: prompt, weight: 1 }],
        cfg_scale: 7,
        height: parseInt(sizes.stability.split("x")[1]),
        width: parseInt(sizes.stability.split("x")[0]),
        samples: 1,
        steps: 30,
      }),
    });
    if (!response.ok)
      throw new Error(`Stability API failed (${response.status})`);
    const data = await response.json();
    // Stability returns base64
    const base64 = data.artifacts?.[0]?.base64;
    return base64 ? `data:image/png;base64,${base64}` : "";
  } else if (provider === "replicate") {
    // Replicate uses a 2-step process: create prediction, then poll for result
    const createUrl = "https://api.replicate.com/v1/predictions";
    const createResponse = await fetch(createUrl, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        version:
          "ac732df83cea7fff18b8472768c88ad041fa750ff7682a21affe81863cbe77e4", // SDXL
        input: { prompt, width: 1024, height: 1024 },
      }),
    });
    if (!createResponse.ok)
      throw new Error(`Replicate create failed (${createResponse.status})`);
    const prediction = await createResponse.json();

    // Poll for result (max 60 seconds)
    let result = null;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const statusResponse = await fetch(prediction.urls.get, {
        headers: { Authorization: `Token ${apiKey}` },
      });
      const status = await statusResponse.json();
      if (status.status === "succeeded") {
        result = status.output?.[0] || status.output;
        break;
      } else if (status.status === "failed") {
        throw new Error("Replicate generation failed");
      }
    }
    return result || "";
  } else if (provider === "huggingface-image" || provider === "huggingface") {
    const url =
      "https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inputs: prompt }),
    });
    if (!response.ok)
      throw new Error(`HuggingFace Image API failed (${response.status})`);
    // HuggingFace returns image blob directly
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  } else if (provider === "pollinations") {
    // Pollinations is free, no API key needed - supports up to 8K
    const encodedPrompt = encodeURIComponent(prompt);
    // Use dynamic resolution from sizes if available
    const pollinationsSize = sizes.pollinations || "1024x1024";
    const [width, height] = pollinationsSize.split("x").map(Number);
    return `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width || 1024}&height=${height || 1024}&nologo=true`;
  } else if (provider === "getimg-ai") {
    const url = "https://api.getimg.ai/v1/stable-diffusion-xl/text-to-image";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        width: 1024,
        height: 1024,
        steps: 30,
        output_format: "png",
      }),
    });
    if (!response.ok)
      throw new Error(`GetImg.ai API failed (${response.status})`);
    const data = await response.json();
    return data.image ? `data:image/png;base64,${data.image}` : "";
  }

  console.warn(`Unknown image provider: ${provider}`);
  throw new Error(`Image provider '${provider}' not implemented`);
}

// --- Helper: Fetch from external video AI provider ---
async function fetchVideoAIExternal({
  provider,
  apiKey,
  prompt,
  duration,
  aspectRatio,
  motionIntensity,
  sourceImage,
}) {
  console.log(`🎬 Calling ${provider} Video API...`);
  console.log(
    `   Duration: ${duration}s, Aspect: ${aspectRatio}, Motion: ${motionIntensity}`,
  );

  if (provider === "openai-sora") {
    // OpenAI Sora - NOTE: As of late 2024, Sora API is not publicly available
    // Sora is only accessible via sora.com interface, not REST API
    // Fallback to Replicate's video models with OpenAI key detection
    console.warn(
      "⚠️ Sora REST API not yet available. Using alternative approach...",
    );

    // Check if user has Replicate key configured, otherwise show helpful message
    const settings = JSON.parse(
      localStorage.getItem("smdeltartApiSettings") || "{}",
    );
    const replicateKey = settings.freeVideoApiKey || settings.freeImageApiKey;

    if (
      replicateKey &&
      (replicateKey.startsWith("r8_") || replicateKey.startsWith("ENC:"))
    ) {
      console.log("📹 Redirecting to Replicate video models...");
      let decryptedKey = replicateKey;
      if (replicateKey.startsWith("ENC:")) {
        decryptedKey = ApiKeyEncryption.decrypt(replicateKey);
      }
      return await fetchVideoAIExternal({
        provider: "replicate-video",
        apiKey: decryptedKey,
        prompt,
        duration,
        aspectRatio,
        motionIntensity,
        sourceImage,
      });
    }

    throw new Error(`Sora API is not yet available via REST API. 
You can:
1. Use Sora directly at sora.com with your ChatGPT Plus subscription
2. Add a Replicate API key in API Settings (Free tier available)
3. Try Luma, Runway, or other video providers`);
  } else if (provider === "runway-gen3" || provider === "runway-i2v") {
    // Runway Gen-3 Alpha API
    const url = "https://api.runwayml.com/v1/text-to-video";

    const body = {
      prompt: prompt,
      duration: Math.min(duration, 10), // Runway max 10 seconds
      aspect_ratio: aspectRatio,
      motion: motionIntensity,
    };

    if (sourceImage) {
      body.init_image = sourceImage;
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => "");
      throw new Error(`Runway API failed (${response.status}): ${err}`);
    }

    // Runway uses async job - poll for result
    const job = await response.json();
    return await pollVideoJob(
      job.id,
      apiKey,
      "https://api.runwayml.com/v1/jobs/",
      "Authorization",
      `Bearer ${apiKey}`,
    );
  } else if (provider === "luma-dream") {
    // Luma Dream Machine API
    const url = "https://api.lumalabs.ai/dream-machine/v1/generations";

    const body = {
      prompt: prompt,
      aspect_ratio: aspectRatio,
      loop: false,
    };

    if (sourceImage) {
      body.keyframes = { frame0: { type: "image", url: sourceImage } };
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => "");
      throw new Error(`Luma API failed (${response.status}): ${err}`);
    }

    const job = await response.json();
    return await pollVideoJob(
      job.id,
      apiKey,
      "https://api.lumalabs.ai/dream-machine/v1/generations/",
      "Authorization",
      `Bearer ${apiKey}`,
    );
  } else if (provider === "kling-ai") {
    // Kling AI Video API
    const url = "https://api.klingai.com/v1/videos/text2video";

    const body = {
      prompt: prompt,
      duration: duration.toString(),
      aspect_ratio: aspectRatio,
      mode: "std", // or 'pro'
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => "");
      throw new Error(`Kling API failed (${response.status}): ${err}`);
    }

    const job = await response.json();
    return await pollVideoJob(
      job.data?.task_id,
      apiKey,
      "https://api.klingai.com/v1/videos/text2video/",
      "Authorization",
      `Bearer ${apiKey}`,
    );
  } else if (provider === "pika-labs") {
    // Pika Labs API
    const url = "https://api.pika.art/v1/generate";

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: prompt,
        aspectRatio: aspectRatio,
        motion:
          motionIntensity === "dynamic"
            ? 1.5
            : motionIntensity === "subtle"
              ? 0.5
              : 1.0,
      }),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => "");
      throw new Error(`Pika API failed (${response.status}): ${err}`);
    }

    const data = await response.json();
    return data.video_url || "";
  } else if (provider === "replicate-video") {
    // Replicate - NOTE: Their API has CORS restrictions
    // We need to use their proxy or a CORS proxy service

    // Option 1: Try direct call first (works from Node.js/server)
    // Option 2: Use cors-anywhere proxy for browser
    const corsProxies = [
      "", // Try direct first
      "https://corsproxy.io/?url=", // Correct format with ?url=
      "https://api.allorigins.win/raw?url=",
    ];

    let lastError = null;

    for (const proxy of corsProxies) {
      try {
        const targetUrl = "https://api.replicate.com/v1/predictions";
        const createUrl = proxy
          ? proxy + encodeURIComponent(targetUrl)
          : targetUrl;
        console.log(`🔄 Trying Replicate via: ${proxy || "direct"}`);

        const createResponse = await fetch(createUrl, {
          method: "POST",
          headers: {
            Authorization: `Token ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            // Correct version format: just the hash, not owner/model:hash
            version: sourceImage
              ? "3f0457e4619daac51203dedb472816fd4af51f3149fa7a9e0b5ffcf1b8172438" // stable-video-diffusion
              : "d4c085db1d0c8e0f6205e9ca7a4e02ed45e02237fda3c536a4d038b78b93e810", // wan-2.1-t2v
            input: sourceImage
              ? {
                  image: sourceImage,
                  motion_bucket_id: 127,
                  fps_id: 6,
                  num_frames: 25,
                }
              : {
                  prompt: prompt,
                  num_frames: Math.min(duration * 8, 49),
                  fps: 8,
                },
          }),
        });

        if (!createResponse.ok) {
          const errText = await createResponse.text().catch(() => "");
          throw new Error(
            `Replicate failed (${createResponse.status}): ${errText}`,
          );
        }

        const prediction = await createResponse.json();
        console.log("📹 Replicate prediction started:", prediction.id);

        // Poll for result (max 180 seconds for video)
        for (let i = 0; i < 90; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          const pollUrl = proxy + prediction.urls.get;
          const statusResponse = await fetch(pollUrl, {
            headers: { Authorization: `Token ${apiKey}` },
          });
          const status = await statusResponse.json();

          if (status.status === "succeeded") {
            console.log("✅ Replicate video ready!");
            return status.output?.[0] || status.output;
          } else if (status.status === "failed") {
            throw new Error(
              "Replicate failed: " + (status.error || "Unknown error"),
            );
          }
          // Update status
          if (i % 5 === 0) {
            console.log(`⏳ Still generating... (${i * 2}s)`);
          }
        }
        throw new Error("Replicate timeout after 3 minutes");
      } catch (err) {
        lastError = err;
        if (
          err.message.includes("CORS") ||
          err.message.includes("Failed to fetch")
        ) {
          console.log(
            `❌ ${proxy || "Direct"} blocked by CORS, trying next...`,
          );
          continue;
        }
        throw err; // Real error, not CORS
      }
    }

    // All proxies failed - suggest FAL.ai instead
    throw new Error(`Replicate CORS blocked from browser. 
Solutions:
1. Use from a server/backend
2. Try HuggingFace (has CORS support)
3. Deploy with a proxy server`);
  } else if (provider === "fal-video") {
    // FAL.ai video - they have CORS support with proper headers
    console.log("🎬 Using FAL.ai for video generation...");

    // FAL.ai queue endpoint for async generation
    const queueUrl = "https://queue.fal.run/fal-ai/cogvideox-5b";

    try {
      const response = await fetch(queueUrl, {
        method: "POST",
        headers: {
          Authorization: `Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: prompt,
          num_frames: Math.min(duration * 8, 49),
          guidance_scale: 6,
          num_inference_steps: 50,
        }),
      });

      if (!response.ok) {
        const err = await response.text().catch(() => "");
        // Check for CORS error message
        if (response.status === 0 || err.includes("CORS")) {
          throw new Error("CORS_BLOCKED");
        }
        throw new Error(`FAL.ai API failed (${response.status}): ${err}`);
      }

      const data = await response.json();

      // If it's a queued response, we need to poll
      if (data.request_id) {
        console.log("📹 FAL.ai job queued:", data.request_id);
        // Poll for result
        for (let i = 0; i < 90; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          const statusUrl = `https://queue.fal.run/fal-ai/cogvideox-5b/requests/${data.request_id}/status`;
          const statusResp = await fetch(statusUrl, {
            headers: { Authorization: `Key ${apiKey}` },
          });
          const status = await statusResp.json();

          if (status.status === "COMPLETED") {
            return (
              status.response?.video?.url || status.response?.video_url || ""
            );
          } else if (status.status === "FAILED") {
            throw new Error("FAL.ai generation failed");
          }
        }
        throw new Error("FAL.ai timeout");
      }

      return data.video?.url || data.video_url || "";
    } catch (err) {
      if (
        err.message === "CORS_BLOCKED" ||
        err.message.includes("Failed to fetch")
      ) {
        throw new Error(`FAL.ai CORS blocked from browser.
Try HuggingFace instead (better browser support).`);
      }
      throw err;
    }
  } else if (provider === "huggingface-video") {
    // HuggingFace with API key - try via CORS proxy
    console.log("🤗 Using HuggingFace with CORS proxy...");

    const corsProxies = [
      "https://corsproxy.io/?",
      "https://api.allorigins.win/raw?url=",
    ];

    // Models to try
    const models = [
      "ali-vilab/text-to-video-ms-1.7b",
      "damo-vilab/text-to-video-ms-1.7b",
    ];

    for (const proxy of corsProxies) {
      for (const model of models) {
        try {
          const targetUrl = `https://api-inference.huggingface.co/models/${model}`;
          console.log(`🎬 Trying ${model} via ${proxy.split("?")[0]}...`);

          const response = await fetch(proxy + encodeURIComponent(targetUrl), {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ inputs: prompt }),
          });

          if (response.ok) {
            const blob = await response.blob();
            if (blob.type.includes("video") || blob.size > 100000) {
              console.log("✅ Video received!");
              return URL.createObjectURL(blob);
            }
          }
          console.log(`❌ ${model}: ${response.status}`);
        } catch (err) {
          console.log(`❌ Proxy error:`, err.message);
        }
      }
    }

    throw new Error(`HuggingFace video generation failed. 
⚠️ Browser CORS blocks most video APIs.
Solutions:
1. Deploy to Vercel/Netlify (APIs work server-side)
2. Use Replicate's web UI: replicate.com
3. Use Sora: sora.com`);
  } else if (provider === "hf-spaces" || provider === "no-key-demo") {
    // Browser-based video is extremely limited due to CORS
    // Show honest status and offer alternatives
    console.log("🆓 Checking available free video options...");

    // Try Gradio Spaces with correct API format (queue-based)
    const spaces = [
      {
        name: "Gradio Video Demo",
        baseUrl: "https://gradio-text-to-video.hf.space",
      },
    ];

    // Most free spaces are down or busy - inform user
    setAiStatus(aiVideoStatus, `⏳ Checking free video generators...`, false);

    for (const space of spaces) {
      try {
        console.log(`🎬 Checking ${space.name}...`);

        // First check if space is alive
        const healthCheck = await fetch(space.baseUrl, {
          method: "HEAD",
          mode: "no-cors", // Just check if reachable
        }).catch(() => null);

        if (!healthCheck) {
          console.log(`❌ ${space.name} unreachable`);
          continue;
        }

        // Try the API
        const response = await fetch(`${space.baseUrl}/api/predict`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: [prompt] }),
        });

        if (response.ok) {
          const data = await response.json();
          if (data.data?.[0]) {
            const videoPath = data.data[0];
            const videoUrl = videoPath.startsWith("http")
              ? videoPath
              : `${space.baseUrl}/file=${videoPath}`;
            console.log("✅ Video generated!");
            return videoUrl;
          }
        }
      } catch (err) {
        console.log(`❌ ${space.name}:`, err.message);
      }
    }

    // All free options failed - provide clear guidance
    throw new Error(`🚫 Free browser video generation unavailable.

This is a browser limitation (CORS), not your fault!

✅ WORKING ALTERNATIVES:
━━━━━━━━━━━━━━━━━━━━━━━
🎬 Sora: sora.com (you have access!)
🎬 Runway: runwayml.com
🎬 Pika: pika.art
🎬 Kling: klingai.com

📦 For API integration:
Deploy this app to Vercel - APIs work server-side!`);
  }

  console.warn(`Unknown video provider: ${provider}`);
  throw new Error(`Video provider '${provider}' not implemented`);
}

// Helper function to poll async video jobs
async function pollVideoJob(
  jobId,
  apiKey,
  baseUrl,
  authHeader,
  authValue,
  maxAttempts = 60,
) {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 2000)); // Poll every 2 seconds

    const statusResponse = await fetch(`${baseUrl}${jobId}`, {
      headers: { [authHeader]: authValue },
    });

    if (!statusResponse.ok) continue;

    const status = await statusResponse.json();

    // Different APIs have different status field names
    const state = status.status || status.state || status.generation_status;

    if (
      state === "succeeded" ||
      state === "completed" ||
      state === "complete"
    ) {
      return (
        status.video_url ||
        status.output?.video ||
        status.assets?.video ||
        status.video ||
        ""
      );
    } else if (state === "failed" || state === "error") {
      throw new Error(
        "Video generation failed: " +
          (status.error || status.failure_reason || "Unknown error"),
      );
    }
    // Still processing, continue polling
  }
  throw new Error("Video generation timeout - please try again");
}

// AI Lab DOM Elements
let aiTextPrompt,
  generateTextBtn,
  aiTextOutputContainer,
  aiTextOutput,
  copyAiTextBtn,
  aiTextStatus;
let aiImagePrompt,
  generateImageBtn,
  aiImageOutputContainer,
  aiImageOutput,
  addAiImageToLibraryBtn,
  aiImageStatus;
let viewFullImageBtn;
let aiImagePromptWithRef,
  generateImageFromRefBtn,
  aiImagePromptFromLink,
  generateImageFromLinkBtn;
let aiImageInput,
  aiImageDropzone,
  aiImagePreview,
  aiPreviewImg,
  clearAiImageBtn;
let aiImageLinkInput, loadImageLinkBtn, aiSettingsToggle, aiSettingsContent;
let aiAspectRatio, aiStylePreset, aiQualityLevel, aiResolution;
let ttsInput,
  generateSpeechBtn,
  testTtsBtn,
  ttsVoice,
  ttsOutputContainer,
  generatedSpeech,
  ttsStatus;

// AI Video Lab DOM Elements
let aiVideoPrompt,
  generateVideoBtn,
  aiVideoOutputContainer,
  aiVideoOutput,
  generatedVideo;
let aiVideoMotionPrompt, generateVideoFromImageBtn;
let aiVideoDropzone,
  aiVideoImageInput,
  aiVideoImagePreview,
  aiVideoPreviewImg,
  clearAiVideoImageBtn;
let aiVideoSettingsToggle, aiVideoSettingsContent;
let aiVideoDuration,
  aiVideoAspectRatio,
  aiVideoProvider,
  aiVideoMotionIntensity;
let downloadVideoBtn, addAiVideoToLibraryBtn, aiVideoStatus;

// TTS Lab DOM Elements (Voice Recording, Transcription, Translation, Text Processing)
let startRecordingBtn,
  stopRecordingBtn,
  recordingStatus,
  recordedAudio,
  transcribeBtn,
  saveToLibraryBtn;
let transcriptionOutput, transcriptionStatus, copyTranscriptionBtn;
let translationInput, sourceLanguage, targetLanguage, translateBtn;
let translationOutput, translationStatus, copyTranslationBtn;
let textProcessingInput,
  improveTextBtn,
  summarizeTextBtn,
  expandTextBtn,
  formalizeTextBtn;
let textProcessingOutput, textProcessingStatus, copyProcessedTextBtn;

// TTS Lab State
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;
let currentAudioBlob = null;
let speechRecognition = null;
let cumulativeTranscript = ""; // Store the cumulative transcript to prevent text loss
let isTranscribing = false;

// --- Tweakable Values ---
const aiTextSystemPrompt =
  "You are a helpful assistant. Generate concise and useful text based on the user's prompt. Respond directly with the generated text, no conversational filler.";
const defaultImageAspectRatio = "1:1";

// State
let currentGeneratedImageUrl = null;
let currentReferenceImageUrl = null;

// Initialize AI Lab Elements
function initAiLabElements() {
  // AI Lab Elements
  aiTextPrompt = document.getElementById("aiTextPrompt");
  generateTextBtn = document.getElementById("generateTextBtn");
  aiTextOutputContainer = document.getElementById("aiTextOutputContainer");
  aiTextOutput = document.getElementById("aiTextOutput");
  copyAiTextBtn = document.getElementById("copyAiTextBtn");
  aiTextStatus = document.getElementById("aiTextStatus");

  aiImagePrompt = document.getElementById("aiImagePrompt");
  generateImageBtn = document.getElementById("generateImageBtn");
  aiImageOutputContainer = document.getElementById("aiImageOutputContainer");
  aiImageOutput = document.getElementById("aiImageOutput");
  addAiImageToLibraryBtn = document.getElementById("addAiImageToLibraryBtn");
  viewFullImageBtn = document.getElementById("viewFullImageBtn");
  aiImageStatus = document.getElementById("aiImageStatus");

  // New image input elements
  aiImagePromptWithRef = document.getElementById("aiImagePromptWithRef");
  generateImageFromRefBtn = document.getElementById("generateImageFromRefBtn");
  aiImagePromptFromLink = document.getElementById("aiImagePromptFromLink");
  generateImageFromLinkBtn = document.getElementById(
    "generateImageFromLinkBtn",
  );
  aiImageInput = document.getElementById("aiImageInput");
  aiImageDropzone = document.getElementById("aiImageDropzone");
  aiImagePreview = document.getElementById("aiImagePreview");
  aiPreviewImg = document.getElementById("aiPreviewImg");
  clearAiImageBtn = document.getElementById("clearAiImageBtn");
  aiImageLinkInput = document.getElementById("aiImageLinkInput");
  loadImageLinkBtn = document.getElementById("loadImageLinkBtn");

  // Settings elements
  aiSettingsToggle = document.getElementById("aiSettingsToggle");
  aiSettingsContent = document.getElementById("aiSettingsContent");
  aiAspectRatio = document.getElementById("aiAspectRatio");
  aiStylePreset = document.getElementById("aiStylePreset");
  aiQualityLevel = document.getElementById("aiQualityLevel");
  aiResolution = document.getElementById("aiResolution");

  // TTS Elements
  ttsInput = document.getElementById("ttsInput");
  generateSpeechBtn = document.getElementById("generateSpeechBtn");
  testTtsBtn = document.getElementById("testTtsBtn");
  ttsVoice = document.getElementById("ttsVoice");
  ttsOutputContainer = document.getElementById("ttsOutputContainer");
  generatedSpeech = document.getElementById("generatedSpeech");
  ttsStatus = document.getElementById("ttsStatus");

  // AI Video Lab Elements
  aiVideoPrompt = document.getElementById("aiVideoPrompt");
  generateVideoBtn = document.getElementById("generateVideoBtn");
  aiVideoOutputContainer = document.getElementById("aiVideoOutputContainer");
  aiVideoOutput = document.getElementById("aiVideoOutput");
  generatedVideo = document.getElementById("generatedVideo");
  aiVideoMotionPrompt = document.getElementById("aiVideoMotionPrompt");
  generateVideoFromImageBtn = document.getElementById(
    "generateVideoFromImageBtn",
  );
  aiVideoDropzone = document.getElementById("aiVideoDropzone");
  aiVideoImageInput = document.getElementById("aiVideoImageInput");
  aiVideoImagePreview = document.getElementById("aiVideoImagePreview");
  aiVideoPreviewImg = document.getElementById("aiVideoPreviewImg");
  clearAiVideoImageBtn = document.getElementById("clearAiVideoImageBtn");
  aiVideoSettingsToggle = document.getElementById("aiVideoSettingsToggle");
  aiVideoSettingsContent = document.getElementById("aiVideoSettingsContent");
  aiVideoDuration = document.getElementById("aiVideoDuration");
  aiVideoAspectRatio = document.getElementById("aiVideoAspectRatio");
  aiVideoProvider = document.getElementById("aiVideoProvider");
  aiVideoMotionIntensity = document.getElementById("aiVideoMotionIntensity");
  downloadVideoBtn = document.getElementById("downloadVideoBtn");
  addAiVideoToLibraryBtn = document.getElementById("addAiVideoToLibraryBtn");
  aiVideoStatus = document.getElementById("aiVideoStatus");

  // TTS Lab Elements
  startRecordingBtn = document.getElementById("startRecordingBtn");
  stopRecordingBtn = document.getElementById("stopRecordingBtn");
  recordingStatus = document.getElementById("recordingStatus");
  recordedAudio = document.getElementById("recordedAudio");
  transcribeBtn = document.getElementById("transcribeBtn");
  saveToLibraryBtn = document.getElementById("saveToLibraryBtn");
  transcriptionOutput = document.getElementById("transcriptionOutput");
  transcriptionStatus = document.getElementById("transcriptionStatus");
  copyTranscriptionBtn = document.getElementById("copyTranscriptionBtn");

  translationInput = document.getElementById("translationInput");
  sourceLanguage = document.getElementById("sourceLanguage");
  targetLanguage = document.getElementById("targetLanguage");
  translateBtn = document.getElementById("translateBtn");
  // translationModel dropdown removed — model derived from api-settings
  translationOutput = document.getElementById("translationOutput");
  translationStatus = document.getElementById("translationStatus");
  copyTranslationBtn = document.getElementById("copyTranslationBtn");

  textProcessingInput = document.getElementById("textProcessingInput");
  improveTextBtn = document.getElementById("improveTextBtn");
  summarizeTextBtn = document.getElementById("summarizeTextBtn");
  expandTextBtn = document.getElementById("expandTextBtn");
  formalizeTextBtn = document.getElementById("formalizeTextBtn");
  textProcessingOutput = document.getElementById("textProcessingOutput");
  textProcessingStatus = document.getElementById("textProcessingStatus");
  copyProcessedTextBtn = document.getElementById("copyProcessedTextBtn");
}

function setupAiLabEventListeners() {
  // AI Lab Event Listeners
  generateTextBtn?.addEventListener("click", handleGenerateText);
  copyAiTextBtn?.addEventListener("click", handleCopyAiText);
  document.getElementById("addAiTextToClipsBtn")?.addEventListener("click", handleAddAiTextToClips);
  setupPromptStudio();

  generateImageBtn?.addEventListener("click", handleGenerateImage);
  generateImageFromRefBtn?.addEventListener(
    "click",
    handleGenerateImageFromRef,
  );
  generateImageFromLinkBtn?.addEventListener(
    "click",
    handleGenerateImageFromLink,
  );
  addAiImageToLibraryBtn?.addEventListener("click", handleAddAiImageToLibrary);
  viewFullImageBtn?.addEventListener("click", handleViewFullImage);
  loadImageLinkBtn?.addEventListener("click", handleLoadImageLink);
  clearAiImageBtn?.addEventListener("click", clearReferenceImage);

  // Settings toggle
  aiSettingsToggle?.addEventListener("click", toggleAiSettings);

  // Image input handling
  aiImageDropzone?.addEventListener("click", () => aiImageInput?.click());
  aiImageInput?.addEventListener("change", handleAiImageSelect);
  aiImageDropzone?.addEventListener("dragover", handleAiDragOver);
  aiImageDropzone?.addEventListener("dragleave", handleAiDragLeave);
  aiImageDropzone?.addEventListener("drop", handleAiDrop);
  document
    .getElementById("addAiRefUrlBtn")
    ?.addEventListener("click", addRefFromUrl);
  document
    .getElementById("clearAiRefsBtn")
    ?.addEventListener("click", clearAllRefs);

  // Tab switching
  document.querySelectorAll(".ai-input-tab-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const inputType = e.target.getAttribute("data-input-type");
      switchAiInputTab(inputType);
    });
  });

  // Paste handling for image input
  document.addEventListener("paste", handleAiPasteImage);

  generateSpeechBtn?.addEventListener("click", handleGenerateSpeech);
  testTtsBtn?.addEventListener("click", handleTestTts);

  // AI Video Lab Event Listeners
  generateVideoBtn?.addEventListener("click", handleGenerateVideo);
  generateVideoFromImageBtn?.addEventListener(
    "click",
    handleGenerateVideoFromImage,
  );
  downloadVideoBtn?.addEventListener("click", handleDownloadVideo);
  addAiVideoToLibraryBtn?.addEventListener("click", handleAddVideoToLibrary);
  aiVideoSettingsToggle?.addEventListener("click", toggleVideoSettings);
  clearAiVideoImageBtn?.addEventListener("click", clearVideoReferenceImage);

  // Video image input handling
  aiVideoDropzone?.addEventListener("click", () => aiVideoImageInput?.click());
  aiVideoImageInput?.addEventListener("change", handleVideoImageSelect);
  aiVideoDropzone?.addEventListener("dragover", handleVideoDragOver);
  aiVideoDropzone?.addEventListener("dragleave", handleVideoDragLeave);
  aiVideoDropzone?.addEventListener("drop", handleVideoDrop);

  // Video tab switching
  document.querySelectorAll(".ai-video-tab-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const inputType = e.target.getAttribute("data-video-input-type");
      switchVideoInputTab(inputType);
    });
  });

  // TTS Lab Event Listeners
  startRecordingBtn?.addEventListener("click", handleStartRecording);
  stopRecordingBtn?.addEventListener("click", handleStopRecording);
  transcribeBtn?.addEventListener("click", handleTranscribe);
  saveToLibraryBtn?.addEventListener("click", handleSaveToLibrary);
  copyTranscriptionBtn?.addEventListener("click", handleCopyTranscription);
  document.getElementById("addTranscriptionToClipsBtn")?.addEventListener("click", handleAddTranscriptionToClips);

  translateBtn?.addEventListener("click", handleTranslate);
  translationInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      handleTranslate();
    }
  });
  copyTranslationBtn?.addEventListener("click", handleCopyTranslation);
  document.getElementById("addTranslationToClipsBtn")?.addEventListener("click", handleAddTranslationToClips);

  improveTextBtn?.addEventListener("click", () =>
    handleTextProcessing("improve"),
  );
  summarizeTextBtn?.addEventListener("click", () =>
    handleTextProcessing("summarize"),
  );
  expandTextBtn?.addEventListener("click", () =>
    handleTextProcessing("expand"),
  );
  formalizeTextBtn?.addEventListener("click", () =>
    handleTextProcessing("formalize"),
  );
  copyProcessedTextBtn?.addEventListener("click", handleCopyProcessedText);
  document.getElementById("addProcessedTextToClipsBtn")?.addEventListener("click", handleAddProcessedTextToClips);

  // Allow Enter key to trigger generation in input fields
  aiTextPrompt?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleGenerateText();
    }
  });
  aiImagePrompt?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") handleGenerateImage();
  });
  aiImagePromptWithRef?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") handleGenerateImageFromRef();
  });
  aiImagePromptFromLink?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") handleGenerateImageFromLink();
  });

  // Cloudinary URL input - Enter to add reference
  document
    .getElementById("cloudinaryUrlInput")
    ?.addEventListener("keypress", (e) => {
      if (e.key === "Enter") addRefFromUrl();
    });

  // Video prompts - Ctrl+Enter for textareas
  aiVideoPrompt?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleGenerateVideo();
    }
  });
  aiVideoMotionPrompt?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleGenerateVideoFromImage();
    }
  });

  // TTS input - Ctrl+Enter for textarea
  ttsInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleGenerateSpeech();
    }
  });
}

// --- Prompt Studio ----------------------------------------------------
// Prompt Studio is local-first. Its deterministic correction sends nothing;
// the explicit AI refine action inherits the active AI Text provider and model.
const PROMPT_STUDIO_DEFAULT_OPTIONS = Object.freeze({
  preset: "universal",
  target: "universal",
  taskType: "general",
  depth: "balanced",
  complexity: "auto",
  preserveTerms: true,
  acceptance: true,
  validation: true,
  phases: false,
  questions: true,
});

const PROMPT_STUDIO_PRESETS = Object.freeze({
  universal: {
    target: "universal",
    taskType: "general",
    depth: "balanced",
    complexity: "auto",
    preserveTerms: true,
    acceptance: true,
    validation: true,
    phases: false,
    questions: true,
  },
  quick: {
    target: "universal",
    taskType: "general",
    depth: "quick",
    complexity: "auto",
    preserveTerms: true,
    acceptance: false,
    validation: false,
    phases: false,
    questions: false,
  },
  coding: {
    target: "codex",
    taskType: "implementation",
    depth: "strict",
    complexity: "auto",
    preserveTerms: true,
    acceptance: true,
    validation: true,
    phases: true,
    questions: true,
  },
  bugfix: {
    target: "codex",
    taskType: "bugfix",
    depth: "strict",
    complexity: "auto",
    preserveTerms: true,
    acceptance: true,
    validation: true,
    phases: false,
    questions: true,
  },
  ui: {
    target: "websim",
    taskType: "ui",
    depth: "balanced",
    complexity: "auto",
    preserveTerms: true,
    acceptance: true,
    validation: true,
    phases: true,
    questions: true,
  },
  audit: {
    target: "universal",
    taskType: "audit",
    depth: "strict",
    complexity: "auto",
    preserveTerms: true,
    acceptance: true,
    validation: true,
    phases: true,
    questions: true,
  },
});

const PROMPT_STUDIO_PROFILE_GUIDANCE = Object.freeze({
  universal:
    "Use platform-neutral wording, available tools, and the established project conventions. Do not invent missing facts.",
  codex:
    "Inspect the repository and its instructions first. Preserve unrelated work, implement the requested change, run relevant checks, and report the exact files and validation performed.",
  copilot:
    "Use the current workspace and open-file context, follow existing code conventions, and propose focused changes that can be reviewed incrementally.",
  websim:
    "Prefer a browser-compatible, responsive, accessible implementation. Use existing project patterns and do not assume a server capability unless it is explicitly available.",
});

const PROMPT_STUDIO_TYPO_FIXES = Object.freeze({
  anaylse: "analyze",
  anaylise: "analyze",
  anaylsis: "analysis",
  analayse: "analyze",
  fuction: "function",
  clpi: "clip",
  diplay: "display",
  loaca: "local",
  foler: "folder",
  floders: "folders",
  elese: "else",
  thier: "their",
  brosers: "browsers",
  borwsers: "browsers",
  littlt: "little",
  correclty: "correctly",
  scv: "svg",
});

let currentPromptStudioText = "";

function getPromptStudioOptions() {
  const readValue = (id, fallback) =>
    document.getElementById(id)?.value || fallback;
  const readChecked = (id, fallback) =>
    document.getElementById(id)?.checked ?? fallback;

  return {
    expanded:
      document.getElementById("promptStudio")?.classList.contains("expanded") ??
      false,
    preset: readValue(
      "promptStudioPreset",
      PROMPT_STUDIO_DEFAULT_OPTIONS.preset,
    ),
    target: readValue(
      "promptStudioTarget",
      PROMPT_STUDIO_DEFAULT_OPTIONS.target,
    ),
    taskType: readValue(
      "promptStudioTask",
      PROMPT_STUDIO_DEFAULT_OPTIONS.taskType,
    ),
    depth: readValue(
      "promptStudioDepth",
      PROMPT_STUDIO_DEFAULT_OPTIONS.depth,
    ),
    complexity: readValue(
      "promptStudioComplexity",
      PROMPT_STUDIO_DEFAULT_OPTIONS.complexity,
    ),
    preserveTerms: readChecked(
      "promptStudioPreserveTerms",
      PROMPT_STUDIO_DEFAULT_OPTIONS.preserveTerms,
    ),
    acceptance: readChecked(
      "promptStudioAcceptance",
      PROMPT_STUDIO_DEFAULT_OPTIONS.acceptance,
    ),
    validation: readChecked(
      "promptStudioValidation",
      PROMPT_STUDIO_DEFAULT_OPTIONS.validation,
    ),
    phases: readChecked(
      "promptStudioPhases",
      PROMPT_STUDIO_DEFAULT_OPTIONS.phases,
    ),
    questions: readChecked(
      "promptStudioQuestions",
      PROMPT_STUDIO_DEFAULT_OPTIONS.questions,
    ),
  };
}

function setPromptStudioOption(id, property, value) {
  const control = document.getElementById(id);
  if (control && value !== undefined) control[property] = value;
}

function applyPromptStudioPreset(presetId) {
  const preset =
    PROMPT_STUDIO_PRESETS[presetId] || PROMPT_STUDIO_PRESETS.universal;
  setPromptStudioOption("promptStudioTarget", "value", preset.target);
  setPromptStudioOption("promptStudioTask", "value", preset.taskType);
  setPromptStudioOption("promptStudioDepth", "value", preset.depth);
  setPromptStudioOption(
    "promptStudioComplexity",
    "value",
    preset.complexity,
  );
  setPromptStudioOption(
    "promptStudioPreserveTerms",
    "checked",
    preset.preserveTerms,
  );
  setPromptStudioOption(
    "promptStudioAcceptance",
    "checked",
    preset.acceptance,
  );
  setPromptStudioOption(
    "promptStudioValidation",
    "checked",
    preset.validation,
  );
  setPromptStudioOption("promptStudioPhases", "checked", preset.phases);
  setPromptStudioOption("promptStudioQuestions", "checked", preset.questions);
  invalidatePromptStudioOutput();
  saveSmartSettings();
  previewPromptStudioAnalysis();
}

function isProtectedPromptToken(token) {
  return (
    /[\\/@#`]/.test(token) ||
    /[._-][A-Za-z0-9]/.test(token) ||
    /[a-z][A-Z]/.test(token) ||
    /[A-Z]{2,}/.test(token)
  );
}

function matchPromptStudioCase(source, replacement) {
  if (source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] === source[0]?.toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function repairPromptStudioTypos(text, preserveTerms) {
  return text
    .split(/(\s+)/)
    .map((token) => {
      if (preserveTerms && isProtectedPromptToken(token)) return token;
      return token.replace(/[A-Za-z]+/g, (word) => {
        const replacement = PROMPT_STUDIO_TYPO_FIXES[word.toLowerCase()];
        return replacement ? matchPromptStudioCase(word, replacement) : word;
      });
    })
    .join("");
}

function countPromptStudioTypos(text) {
  return text.split(/\s+/).reduce((count, token) => {
    if (isProtectedPromptToken(token)) return count;
    const word = token.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "").toLowerCase();
    return count + (PROMPT_STUDIO_TYPO_FIXES[word] ? 1 : 0);
  }, 0);
}

function normalizePromptStudioText(text, preserveTerms = true) {
  const normalized = String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .replace(/^let['’]s\s+continue\s+(?:on\s+)?/i, "Continue ");
  return repairPromptStudioTypos(normalized, preserveTerms);
}

function promptStudioSentence(value) {
  const text = String(value || "")
    .replace(/^[-*•\d.)\s]+/, "")
    .replace(/^(?:also|then|please)\s+/i, "")
    .trim();
  if (!text) return "";
  const firstLetter = text.search(/[A-Za-z]/);
  const cased =
    firstLetter >= 0
      ? text.slice(0, firstLetter) +
        text[firstLetter].toUpperCase() +
        text.slice(firstLetter + 1)
      : text;
  return /[.!?;:]$/.test(cased) ? cased : cased + ".";
}

function splitPromptStudioClauses(text) {
  const segmented = String(text || "")
    .replace(/([.!?;])\s+(?=[A-Za-z])/g, "$1\n")
    .replace(
      /\s+(?=(?:also|then|please|finally|next)\b)/gi,
      "\n",
    );
  const clauses = segmented
    .split(/\n+/)
    .map(promptStudioSentence)
    .filter(Boolean);
  return [...new Set(clauses)];
}

function analyzePromptDraft(text, options = getPromptStudioOptions()) {
  const cleaned = normalizePromptStudioText(text, options.preserveTerms);
  const words = cleaned.match(/\b[\w'-]+\b/g) || [];
  const wordCount = words.length;
  const typoCount = countPromptStudioTypos(text);
  const ambiguityCount = (
    cleaned.match(
      /\b(?:it|this|that|there|thing|things|something|somehow|etc)\b/gi,
    ) || []
  ).length;
  const actionCount = (
    cleaned.match(
      /\b(?:add|build|change|create|debug|design|fix|implement|manage|move|remove|review|save|test|update|verify)\b/gi,
    ) || []
  ).length;
  const technicalSignals = new Set(
    (
      cleaned.match(
        /\b(?:api|browser|code|component|database|deploy|file|folder|github|html|javascript|json|library|localstorage|model|prompt|react|repository|security|storage|test|ui|ux|vercel|zip)\b/gi,
      ) || []
    ).map((term) => term.toLowerCase()),
  );
  const constraintCount = (
    cleaned.match(
      /\b(?:must|never|only|preserve|required|should|without|fallback|compatible)\b/gi,
    ) || []
  ).length;
  const hasValidation = /\b(?:acceptance|check|test|validate|verify)\b/i.test(
    cleaned,
  );
  const hasRiskSignals =
    /\b(?:auth|credential|encrypt|migration|permission|privacy|security|storage|production|deploy)\b/i.test(
      cleaned,
    );
  const hasStructure = /\n\s*(?:[-*•]|\d+[.)])\s+/.test(cleaned);
  const namedTargets = [
    /\bcodex\b/i,
    /\bcopilot\b/i,
    /\bwebsim\b/i,
    /\bvercel\b/i,
  ].filter((pattern) => pattern.test(cleaned)).length;

  let score = 0;
  const reasons = [];
  if (wordCount > 160) {
    score += 3;
    reasons.push("long, multi-detail request");
  } else if (wordCount > 80) {
    score += 2;
    reasons.push("detailed request");
  } else if (wordCount > 35) {
    score += 1;
    reasons.push("moderate request length");
  }
  if (actionCount > 5) {
    score += 2;
    reasons.push("many requested actions");
  } else if (actionCount > 2) {
    score += 1;
    reasons.push("multiple requested actions");
  }
  if (technicalSignals.size > 4) {
    score += 2;
    reasons.push("cross-component technical context");
  } else if (technicalSignals.size > 0) {
    score += 1;
    reasons.push("technical context");
  }
  if (constraintCount > 1) {
    score += 1;
    reasons.push("explicit constraints");
  }
  if (hasValidation || hasRiskSignals) {
    score += 2;
    reasons.push("validation or risk-sensitive work");
  }
  if (namedTargets > 1) {
    score += 1;
    reasons.push("multiple target systems");
  }
  if (hasStructure) score += 1;
  if (ambiguityCount > 2) {
    score += 1;
    reasons.push("ambiguous references");
  }

  const detectedLevel =
    score <= 2 ? "low" : score <= 5 ? "medium" : score <= 8 ? "high" : "max";
  const effectiveLevel =
    options.complexity === "auto" ? detectedLevel : options.complexity;
  const recommendations = {
    low: { modelClass: "Fast", reasoning: "Low" },
    medium: { modelClass: "Balanced", reasoning: "Medium" },
    high: { modelClass: "Deep", reasoning: "High" },
    max: { modelClass: "Maximum", reasoning: "Extra high" },
  };
  const recommendation =
    recommendations[effectiveLevel] || recommendations.medium;

  const issues = [];
  if (typoCount) {
    issues.push(
      typoCount +
        " likely spelling " +
        (typoCount === 1 ? "issue was" : "issues were") +
        " repaired",
    );
  }
  if (ambiguityCount > 1) {
    issues.push(
      "Ambiguous references such as “this”, “it”, or “things” need context",
    );
  }
  if (wordCount > 70 && !hasStructure) {
    issues.push("The request is long but has no explicit structure");
  }
  if (!hasValidation && ["implementation", "bugfix", "ui"].includes(options.taskType)) {
    issues.push("No validation or done criteria are stated");
  }
  if (
    /\b(?:must|required)\b/i.test(cleaned) &&
    /\b(?:optional|if possible|may)\b/i.test(cleaned)
  ) {
    issues.push("Mandatory and optional requirements should be prioritized");
  }
  if (
    ["implementation", "bugfix", "ui"].includes(options.taskType) &&
    technicalSignals.size === 0
  ) {
    issues.push("The target workspace, platform, or files are not explicit");
  }
  if (!issues.length) issues.push("No major ambiguity detected");

  const clarityPenalty =
    typoCount * 4 +
    Math.min(ambiguityCount * 4, 20) +
    (wordCount > 70 && !hasStructure ? 12 : 0) +
    (!hasValidation &&
    ["implementation", "bugfix", "ui"].includes(options.taskType)
      ? 8
      : 0);
  const clarity = Math.max(25, Math.min(100, 100 - clarityPenalty));
  const estimateTokens = Math.max(1, Math.ceil(cleaned.length / 4));
  const reasonText =
    (options.complexity === "auto"
      ? "Auto-detected from "
      : "Manual level selected; detected signals include ") +
    (reasons.length ? reasons.join(", ") : "a short, focused request") +
    ". Recommendation is advisory and does not change your configured model.";

  return {
    cleaned,
    clauses: splitPromptStudioClauses(cleaned),
    wordCount,
    estimateTokens,
    clarity,
    issues,
    score,
    detectedLevel,
    level: effectiveLevel,
    modelClass: recommendation.modelClass,
    reasoning: recommendation.reasoning,
    reasonText,
  };
}

function getPromptStudioAcceptanceCriteria(taskType) {
  const criteria = {
    implementation: [
      "The requested behavior is implemented in the existing architecture.",
      "Existing unrelated behavior remains unchanged.",
      "The final result includes a concise change summary.",
    ],
    bugfix: [
      "The original failure can be reproduced or explained.",
      "The root cause is fixed rather than hidden by a workaround.",
      "Regression coverage or a repeatable verification step is included.",
    ],
    ui: [
      "The requested interaction works at narrow and wide layouts.",
      "Controls have clear labels, keyboard behavior, and visible states.",
      "The implementation follows the existing visual system.",
    ],
    audit: [
      "Findings distinguish confirmed issues, risks, and recommendations.",
      "Each finding points to relevant evidence or affected areas.",
      "Recommendations are prioritized by impact and effort.",
    ],
    research: [
      "Claims are separated from assumptions.",
      "Sources or evidence are identified where available.",
      "The answer closes with a practical recommendation.",
    ],
    writing: [
      "Meaning, names, and required terminology are preserved.",
      "The result matches the requested tone and audience.",
      "The output is clear enough to use without another rewrite.",
    ],
    general: [
      "The result preserves the original intent.",
      "Requirements and constraints are addressed explicitly.",
      "Unknowns are labeled instead of invented.",
    ],
  };
  return criteria[taskType] || criteria.general;
}

function buildCorrectedPrompt(text, options, analysis) {
  const clauses = analysis.clauses.length
    ? analysis.clauses
    : [promptStudioSentence(analysis.cleaned)];
  const goal = clauses[0] || "Complete the requested task.";
  const requirements = clauses.length > 1 ? clauses.slice(1) : clauses;
  const constraints = clauses.filter((clause) =>
    /^(?:must|never|only|preserve|required|should|without|keep|ensure|do not)\b/i.test(
      clause,
    ),
  );
  const profileName =
    options.target === "websim"
      ? "Websim"
      : options.target === "codex"
        ? "Codex"
        : options.target === "copilot"
          ? "Copilot"
          : "Universal";
  const taskName = {
    implementation: "Implementation",
    bugfix: "Bug fix",
    ui: "UI / UX",
    audit: "Audit / analysis",
    research: "Research",
    writing: "Writing",
    general: "General request",
  }[options.taskType];

  const sections = [];
  sections.push("# Task\n" + goal);
  sections.push(
    "# Target profile\n- Assistant: " +
      profileName +
      "\n- Task type: " +
      taskName +
      "\n- Complexity: " +
      analysis.level[0].toUpperCase() +
      analysis.level.slice(1) +
      "\n- Suggested model class: " +
      analysis.modelClass +
      "\n- Suggested reasoning: " +
      analysis.reasoning,
  );
  sections.push(
    "# Requirements\n" +
      requirements.map((item, index) => index + 1 + ". " + item).join("\n"),
  );

  const executionGuidance =
    PROMPT_STUDIO_PROFILE_GUIDANCE[options.target] ||
    PROMPT_STUDIO_PROFILE_GUIDANCE.universal;
  const constraintItems = [executionGuidance];
  if (options.preserveTerms) {
    constraintItems.push(
      "Preserve literal product names, identifiers, code, URLs, and file paths.",
    );
  }
  constraints.forEach((item) => {
    if (!constraintItems.includes(item)) constraintItems.push(item);
  });
  sections.push(
    "# Constraints\n" +
      constraintItems.map((item) => "- " + item).join("\n"),
  );

  if (
    options.phases &&
    ["high", "max"].includes(analysis.level)
  ) {
    sections.push(
      "# Work phases\n" +
        "1. Inspect the relevant context and identify dependencies.\n" +
        "2. Confirm the implementation plan and unresolved assumptions.\n" +
        "3. Implement the smallest coherent set of changes.\n" +
        "4. Validate the complete user flow and report remaining risks.",
    );
  }

  if (options.acceptance) {
    sections.push(
      "# Acceptance criteria\n" +
        getPromptStudioAcceptanceCriteria(options.taskType)
          .map((item) => "- " + item)
          .join("\n"),
    );
  }

  if (options.validation) {
    const validationItems = [
      "Run the most relevant available checks for the affected area.",
      "Verify the primary user flow and at least one failure or edge case.",
      "Report any check that could not be run and why.",
    ];
    sections.push(
      "# Validation\n" +
        validationItems.map((item) => "- " + item).join("\n"),
    );
  }

  if (options.questions) {
    const questions = [];
    if (
      analysis.issues.some((item) => item.startsWith("Ambiguous references"))
    ) {
      questions.push(
        "Resolve ambiguous references using the current workspace context; ask only if the choice materially changes the result.",
      );
    }
    if (
      analysis.issues.some((item) => item.startsWith("Mandatory and optional"))
    ) {
      questions.push(
        "Separate required behavior from optional improvements before implementation.",
      );
    }
    if (
      analysis.issues.some((item) => item.startsWith("The target workspace"))
    ) {
      questions.push(
        "Confirm the target workspace or files if they cannot be inferred safely.",
      );
    }
    if (questions.length) {
      sections.push(
        "# Assumptions and questions\n" +
          questions.map((item) => "- " + item).join("\n"),
      );
    }
  }

  if (options.depth === "quick") {
    return sections
      .filter(
        (section) =>
          section.startsWith("# Task") ||
          section.startsWith("# Requirements") ||
          section.startsWith("# Constraints"),
      )
      .join("\n\n");
  }

  if (options.depth === "strict") {
    sections.push(
      "# Response format\n" +
        "- Lead with the completed outcome or prioritized findings.\n" +
        "- Keep implementation notes concise and actionable.\n" +
        "- Do not claim success without naming the validation performed.",
    );
  }

  return sections.join("\n\n");
}

function renderPromptStudioAnalysis(analysis) {
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };
  const label =
    analysis.level[0].toUpperCase() + analysis.level.slice(1);
  setText("promptStudioComplexityBadge", "Complexity: " + label);
  setText("promptStudioModelBadge", "Model class: " + analysis.modelClass);
  setText("promptStudioReasoningBadge", "Reasoning: " + analysis.reasoning);
  setText("promptStudioClarityBadge", "Clarity: " + analysis.clarity + "%");
  setText(
    "promptStudioSizeBadge",
    "Size: " +
      analysis.wordCount +
      " words · ~" +
      analysis.estimateTokens +
      " tokens",
  );
  setText("promptStudioReason", analysis.reasonText);

  const issues = document.getElementById("promptStudioIssues");
  if (issues) {
    issues.innerHTML = analysis.issues
      .map((issue) => "<li>" + escapeHtml(issue) + "</li>")
      .join("");
  }
}

function getPromptStudioSource() {
  return (
    document.getElementById("promptStudioInput")?.value.trim() ||
    aiTextPrompt?.value.trim() ||
    ""
  );
}

function invalidatePromptStudioOutput() {
  currentPromptStudioText = "";
  const output = document.getElementById("promptStudioOutput");
  if (output) output.value = "";
  document
    .getElementById("promptStudioOutputWrap")
    ?.classList.remove("visible");
}

function previewPromptStudioAnalysis() {
  const source = getPromptStudioSource();
  if (!source) return;
  renderPromptStudioAnalysis(
    analyzePromptDraft(source, getPromptStudioOptions()),
  );
}

function handlePromptStudioCorrect() {
  const input = document.getElementById("promptStudioInput");
  const output = document.getElementById("promptStudioOutput");
  const outputWrap = document.getElementById("promptStudioOutputWrap");
  const source = getPromptStudioSource();
  if (!source) {
    showToast("Enter a request in Prompt Studio or AI Text first.", "warning");
    input?.focus();
    return;
  }
  if (input && !input.value.trim()) input.value = source;

  const options = getPromptStudioOptions();
  const analysis = analyzePromptDraft(source, options);
  currentPromptStudioText = buildCorrectedPrompt(source, options, analysis);
  renderPromptStudioAnalysis(analysis);
  if (output) output.value = currentPromptStudioText;
  outputWrap?.classList.add("visible");
  setPromptStudioRunStatus("Corrected locally · nothing was sent.");
  showToast("Prompt corrected locally. Review it before use.", "success");
}

function setPromptStudioRunStatus(message, isError = false) {
  const status = document.getElementById("promptStudioRunStatus");
  if (!status) return;
  status.textContent = message || "";
  status.classList.toggle("error", isError);
}

function updatePromptStudioProviderBadge() {
  const badge = document.getElementById("promptStudioProviderBadge");
  if (!badge) return;
  const providerText =
    document
      .querySelector("#textProviderStatus .status-value")
      ?.textContent?.trim() || "not configured";
  badge.textContent = "AI Text: " + providerText;
}

function updateTranslationProviderHint() {
  const hint = document.getElementById("translationProviderHint");
  if (!hint) return;
  const browserState = globalThis.Translator
    ? "On-device browser translation available"
    : "On-device browser translation unavailable";
  const provider =
    document
      .querySelector("#textProviderStatus .status-value")
      ?.textContent?.trim() || "not configured";
  hint.textContent =
    browserState + " · AI Text fallback: " + provider;
}

function updateImageReferenceSupportHint() {
  const hint = document.getElementById("aiReferenceSupport");
  if (!hint) return;
  if (isWebSimEnvironment()) {
    hint.textContent =
      "Up to 2 references · WebSim cross-image generation is available.";
    return;
  }

  const rawSettings = loadApiSettings();
  const legacySettings = convertApiSettingsToLegacyFormat(rawSettings);
  const provider =
    legacySettings?.image?.paidApi ||
    legacySettings?.image?.freeApi ||
    "not configured";
  if (isOpenAIImageProvider(provider)) {
    const model = getSelectedOpenAIImageModel(provider, rawSettings);
    hint.textContent = supportsOpenAIReferenceImages(model)
      ? `Up to 2 references · OpenAI image editing is available with ${model} and high input fidelity.`
      : `OpenAI is active, but ${model} cannot edit references. Select a GPT Image model in API Settings.`;
    return;
  }

  hint.textContent =
    `Up to 2 references · active provider: ${provider}. Reference editing currently supports WebSim and OpenAI GPT Image.`;
}

async function handlePromptStudioAiRefine() {
  const source = getPromptStudioSource();
  const input = document.getElementById("promptStudioInput");
  const output = document.getElementById("promptStudioOutput");
  const outputWrap = document.getElementById("promptStudioOutputWrap");
  const button = document.getElementById("promptStudioAiRefineBtn");

  if (!source) {
    showToast("Enter a request in Prompt Studio or AI Text first.", "warning");
    input?.focus();
    return;
  }
  if (input && !input.value.trim()) input.value = source;

  const options = getPromptStudioOptions();
  const analysis = analyzePromptDraft(source, options);
  const localDraft = buildCorrectedPrompt(source, options, analysis);
  currentPromptStudioText = localDraft;
  renderPromptStudioAnalysis(analysis);
  if (output) output.value = localDraft;
  outputWrap?.classList.add("visible");

  button?.setAttribute("disabled", "");
  setPromptStudioRunStatus(
    "Refining with the active AI Text provider/model…",
  );

  const targetName =
    options.target === "universal"
      ? "Codex, GitHub Copilot, and Websim"
      : options.target;
  const refinementPrompt =
    "Edit the prompt below for maximum compatibility with " +
    targetName +
    ". Preserve all names, paths, code, constraints, and user intent. " +
    "Improve grammar, priority, scope, acceptance criteria, and validation. " +
    "Do not execute or answer the request. Return only the revised prompt.\n\n" +
    localDraft;

  try {
    const result = await runConfiguredTextTask({
      prompt: refinementPrompt,
      systemPrompt:
        "You are a prompt editor. Return only an improved request; never perform the requested work.",
      taskLabel: "Prompt Studio",
    });
    currentPromptStudioText = result.text;
    if (output) output.value = result.text;
    setPromptStudioRunStatus(
      "Refined with " +
        result.provider +
        (result.model ? " · " + result.model : ""),
    );
    showToast("Prompt refined with the active AI Text model.", "success");
  } catch (error) {
    console.error("Prompt Studio AI refinement failed:", error);
    setPromptStudioRunStatus(
      "AI refinement failed: " +
        error.message +
        " The local correction was kept.",
      true,
    );
    showToast("AI refinement failed; local correction kept.", "error");
  } finally {
    button?.removeAttribute("disabled");
  }
}

async function handlePromptStudioCopy() {
  const text =
    document.getElementById("promptStudioOutput")?.value.trim() ||
    currentPromptStudioText;
  if (!text) {
    showToast("Correct a prompt first.", "warning");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast("Corrected prompt copied.", "success");
  } catch (error) {
    console.warn("Prompt Studio copy failed:", error);
    showToast("Copy failed. Select the corrected prompt manually.", "error");
  }
}

function handlePromptStudioReplace() {
  const text =
    document.getElementById("promptStudioOutput")?.value.trim() ||
    currentPromptStudioText;
  if (!text || !aiTextPrompt) {
    showToast("Correct a prompt first.", "warning");
    return;
  }
  aiTextPrompt.value = text;
  aiTextPrompt.dispatchEvent(new Event("input", { bubbles: true }));
  aiTextPrompt.focus();
  showToast("Corrected prompt placed in AI Text. It was not sent.", "success");
}

function handlePromptStudioAddToClips() {
  const text =
    document.getElementById("promptStudioOutput")?.value.trim() ||
    currentPromptStudioText;
  if (!text) {
    showToast("Correct a prompt first.", "warning");
    return;
  }
  const options = getPromptStudioOptions();
  const profile =
    options.target[0].toUpperCase() + options.target.slice(1);
  addClip({
    type: "text",
    content: text,
    name: "Prompt Studio · " + profile,
  });
}

function setupPromptStudio() {
  const root = document.getElementById("promptStudio");
  if (!root || root.dataset.initialized === "true") return;
  root.dataset.initialized = "true";

  document
    .getElementById("promptStudioToggle")
    ?.addEventListener("click", () => {
      const expanded = root.classList.toggle("expanded");
      document
        .getElementById("promptStudioToggle")
        ?.setAttribute("aria-expanded", String(expanded));
      saveSmartSettings();
    });

  document
    .getElementById("promptStudioPreset")
    ?.addEventListener("change", (event) => {
      applyPromptStudioPreset(event.target.value);
    });

  [
    "promptStudioTarget",
    "promptStudioTask",
    "promptStudioDepth",
    "promptStudioComplexity",
    "promptStudioPreserveTerms",
    "promptStudioAcceptance",
    "promptStudioValidation",
    "promptStudioPhases",
    "promptStudioQuestions",
  ].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      invalidatePromptStudioOutput();
      saveSmartSettings();
      previewPromptStudioAnalysis();
    });
  });

  document
    .getElementById("promptStudioInput")
    ?.addEventListener("input", () => {
      invalidatePromptStudioOutput();
      previewPromptStudioAnalysis();
    });
  aiTextPrompt?.addEventListener("input", () => {
    if (!document.getElementById("promptStudioInput")?.value.trim()) {
      invalidatePromptStudioOutput();
      previewPromptStudioAnalysis();
    }
  });
  document
    .getElementById("promptStudioCorrectBtn")
    ?.addEventListener("click", handlePromptStudioCorrect);
  document
    .getElementById("promptStudioAiRefineBtn")
    ?.addEventListener("click", handlePromptStudioAiRefine);
  document
    .getElementById("promptStudioCopyBtn")
    ?.addEventListener("click", handlePromptStudioCopy);
  document
    .getElementById("promptStudioReplaceBtn")
    ?.addEventListener("click", handlePromptStudioReplace);
  document
    .getElementById("promptStudioClipBtn")
    ?.addEventListener("click", handlePromptStudioAddToClips);

  updatePromptStudioProviderBadge();
  updateTranslationProviderHint();
  updateImageReferenceSupportHint();
  previewPromptStudioAnalysis();
}

// --- Text Generation ---
function createTextPipelineTracker(label) {
  return {
    attempts: [],
    log(provider, status, error = null) {
      this.attempts.push({ provider, status, error });
      const icon =
        status === "success" ? "✅" : status === "skip" ? "⏭️" : "❌";
      console.log(
        icon +
          " " +
          label +
          " pipeline: " +
          provider +
          " → " +
          status +
          (error ? " (" + error + ")" : ""),
      );
    },
    summary() {
      console.log(label + " pipeline summary:", this.attempts);
    },
  };
}

/**
 * Run a text-only task through the same active provider/model pipeline as
 * AI Text. Secure Proxy mode is supported because fetchTextAIExternal owns
 * the proxy routing and does not require a browser-stored key.
 */
async function runConfiguredTextTask({
  prompt,
  systemPrompt = aiTextSystemPrompt,
  taskLabel = "AI Text",
} = {}) {
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) throw new Error("A prompt is required.");

  const isWebSim = isWebSimEnvironment();
  const rawApiSettings = loadApiSettings();
  const apiSettings = convertApiSettingsToLegacyFormat(rawApiSettings);
  const pipeline = createTextPipelineTracker(taskLabel);
  let resultText = "";
  let usedProvider = "";
  let usedModel = "";

  const attemptProvider = async (provider, apiKey, label) => {
    if (!provider) return "";
    pipeline.log(label, "attempting");
    try {
      const text = await fetchTextAIExternal({
        provider,
        apiKey: apiKey || "",
        prompt: cleanPrompt,
        systemPrompt,
      });
      if (text) {
        usedProvider = provider;
        usedModel = getModelForProvider("text", provider);
        pipeline.log(label, "success");
        return text;
      }
      pipeline.log(label, "failed", "empty response");
    } catch (error) {
      pipeline.log(label, "failed", error.message);
    }
    return "";
  };

  if (isWebSim) {
    pipeline.log("websim", "attempting");
    try {
      const completion = await websim.chat.completions.create({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: cleanPrompt },
        ],
      });
      resultText = completion.content || "";
      if (resultText) {
        usedProvider = "websim";
        usedModel = "managed";
        pipeline.log("websim", "success");
      }
    } catch (error) {
      pipeline.log("websim", "failed", error.message);
    }
  }

  const isProxyMode = apiSettings?.providerMode === "proxy";
  if (!resultText && apiSettings?.text?.provider !== "websim") {
    const paidProvider = apiSettings?.text?.paidApi;
    if (
      paidProvider &&
      (apiSettings?.text?.paidApiKey || isProxyMode)
    ) {
      resultText = await attemptProvider(
        paidProvider,
        apiSettings.text.paidApiKey,
        paidProvider + " (paid)",
      );
    } else {
      pipeline.log("paid API", "skip", "not configured");
    }

    const freeProvider = apiSettings?.text?.freeApi;
    const freeConfigured =
      freeProvider &&
      (isProxyMode ||
        freeProvider === "ollama" ||
        apiSettings?.text?.freeApiKey);
    if (!resultText && freeConfigured) {
      resultText = await attemptProvider(
        freeProvider,
        apiSettings.text.freeApiKey || "",
        freeProvider + " (free)",
      );
    } else if (!resultText) {
      pipeline.log("free API", "skip", "not configured");
    }
  }

  if (!resultText) {
    const fallbacks = [
      { provider: "groq", key: apiSettings?.text?.freeApiKey || "" },
      {
        provider: "huggingface",
        key: apiSettings?.text?.freeApiKey || "",
      },
      { provider: "ollama", key: "" },
    ];
    for (const fallback of fallbacks) {
      if (!fallback.key && fallback.provider !== "ollama") {
        pipeline.log(
          fallback.provider + " (fallback)",
          "skip",
          "no key",
        );
        continue;
      }
      resultText = await attemptProvider(
        fallback.provider,
        fallback.key,
        fallback.provider + " (fallback)",
      );
      if (resultText) break;
    }
  }

  pipeline.summary();
  if (!resultText) {
    const error = new Error(
      "All text providers failed. Check API Settings.",
    );
    error.attempts = pipeline.attempts;
    throw error;
  }

  return {
    text: String(resultText).trim(),
    provider: usedProvider,
    model: usedModel,
    attempts: pipeline.attempts,
  };
}

// --- Text Generation ---
async function handleGenerateText() {
  const prompt = aiTextPrompt?.value.trim();
  if (!prompt) {
    setAiStatus(aiTextStatus, "Please enter a prompt.", true);
    return;
  }

  setAiLabLoadingState(
    aiTextOutput,
    aiTextStatus,
    copyAiTextBtn,
    true,
    "Generating text...",
  );
  aiTextOutput.innerHTML = "";

  try {
    const result = await runConfiguredTextTask({
      prompt,
      systemPrompt: aiTextSystemPrompt,
      taskLabel: "AI Text",
    });
    aiTextOutput.innerHTML = escapeHtml(result.text).replace(/\n/g, "<br>");
    setAiLabLoadingState(
      aiTextOutput,
      aiTextStatus,
      copyAiTextBtn,
      false,
      result.provider +
        (result.model ? " · " + result.model : ""),
    );
    copyAiTextBtn?.classList.remove("hidden");
    document
      .getElementById("addAiTextToClipsBtn")
      ?.classList.remove("hidden");
  } catch (error) {
    console.error("❌ AI Text Generation Error:", error);
    setAiLabLoadingState(
      aiTextOutput,
      aiTextStatus,
      copyAiTextBtn,
      false,
      "Error: " + error.message,
      true,
    );
  }
}

function handleCopyAiText() {
  const textToCopy = aiTextOutput?.innerText;
  if (textToCopy) {
    navigator.clipboard
      .writeText(textToCopy)
      .then(() => setAiStatus(aiTextStatus, "Copied!"))
      .catch((err) => {
        console.error("Failed to copy AI text:", err);
        setAiStatus(aiTextStatus, "Copy failed.", true);
      });
  }
}

function handleAddAiTextToClips() {
  const text = aiTextOutput?.innerText?.trim();
  if (!text) {
    setAiStatus(aiTextStatus, "No generated text to add.", true);
    return;
  }
  if (addClip({ type: "text", content: text, name: "AI Lab text" })) {
    setAiStatus(aiTextStatus, "Added to Clips!");
  }
}

// --- Image Generation ---
async function handleGenerateImage() {
  const prompt = getEnhancedPrompt(aiImagePrompt?.value.trim());
  if (!prompt) {
    setAiStatus(aiImageStatus, "Please enter a prompt.", true);
    return;
  }
  await generateImageWithSettings(prompt, null);
}

async function handleGenerateImageFromRef() {
  const hasMultiRefs =
    typeof multiRefImages !== "undefined" && multiRefImages.length > 0;
  const prompt =
    getEnhancedPrompt(aiImagePromptWithRef?.value.trim()) ||
    (multiRefImages.length > 1
      ? "Blend the two reference images into one coherent new image."
      : "Create a new image guided by the reference image.");
  if (!currentReferenceImageUrl && !hasMultiRefs) {
    setAiStatus(
      aiImageStatus,
      "Please upload at least one reference image first.",
      true,
    );
    return;
  }
  await generateImageWithSettings(prompt, currentReferenceImageUrl);
}

async function handleGenerateImageFromLink() {
  const prompt =
    getEnhancedPrompt(aiImagePromptFromLink?.value.trim()) ||
    "Create a new image guided by this reference image.";
  const linkUrl = aiImageLinkInput?.value.trim();
  if (!linkUrl) {
    setAiStatus(aiImageStatus, "Please enter an image URL first.", true);
    return;
  }
  await generateImageWithSettings(prompt, linkUrl);
}

async function generateImageWithSettings(prompt, referenceImageUrl = null) {
  setAiLabLoadingState(
    aiImageOutput,
    aiImageStatus,
    addAiImageToLibraryBtn,
    true,
    "Generating image...",
  );
  aiImageOutput.innerHTML = "";
  aiImageOutput.classList.add("loading");
  aiImageOutput.dataset.status = "Generating...";
  currentGeneratedImageUrl = null;
  currentAiImageLibraryRef = null;
  viewFullImageBtn?.classList.add("hidden");

  const isWebSim = isWebSimEnvironment();
  const rawApiSettings = loadApiSettings();
  const apiSettings = convertApiSettingsToLegacyFormat(rawApiSettings);
  const aspectRatio = aiAspectRatio?.value || defaultImageAspectRatio;

  // Pipeline tracking (same pattern as Text AI)
  const pipeline = {
    attempts: [],
    log(provider, status, error = null) {
      const entry = { provider, status, error, time: new Date().toISOString() };
      this.attempts.push(entry);
      const icon =
        status === "success"
          ? "✅"
          : status === "skip"
            ? "⏭️"
            : status === "attempting"
              ? "🔄"
              : "❌";
      console.log(
        `${icon} Image Pipeline [${this.attempts.length}]: ${provider} → ${status}${error ? ` (${error})` : ""}`,
      );
    },
    summary() {
      console.log("🖼️ ═══════════════════════════════════════");
      console.log("🖼️ IMAGE GENERATION PIPELINE SUMMARY");
      console.log("🖼️ ═══════════════════════════════════════");
      this.attempts.forEach((a, i) => {
        const icon =
          a.status === "success" ? "✅" : a.status === "skip" ? "⏭️" : "❌";
        console.log(
          `🖼️ ${i + 1}. ${icon} ${a.provider}: ${a.status}${a.error ? ` - ${a.error}` : ""}`,
        );
      });
      console.log("🖼️ ═══════════════════════════════════════");
    },
  };

  const requestedReferenceUrls = referenceImageUrl
    ? Array.from(
        new Set([
          referenceImageUrl,
          ...(typeof getMultiRefUrls === "function"
            ? getMultiRefUrls()
            : []),
        ]),
      ).slice(0, MAX_AI_REFERENCE_IMAGES)
    : [];

  try {
    let imageUrl = "";
    const configuredExternalProvider =
      apiSettings?.image?.paidApi || apiSettings?.image?.freeApi || "";
    if (
      requestedReferenceUrls.length &&
      !isWebSim &&
      !isOpenAIImageProvider(configuredExternalProvider)
    ) {
      throw new Error(
        `Reference editing is not supported by "${configuredExternalProvider || "the active provider"}". Select WebSim or OpenAI with a GPT Image model.`,
      );
    }

    // Step 1: WebSim (if available)
    if (isWebSim) {
      pipeline.log("websim", "attempting");
      try {
        const generationParams = {
          prompt: prompt,
          aspect_ratio: aspectRatio,
        };

        if (requestedReferenceUrls.length) {
          const imageInputs = [];
          for (const refUrl of requestedReferenceUrls) {
            try {
              const dataUrl = await convertToDataUrl(refUrl);
              imageInputs.push({ url: dataUrl });
            } catch (error) {
              console.warn("Failed to process reference image:", error);
            }
          }
          if (imageInputs.length) {
            generationParams.image_inputs = imageInputs;
          }
        }

        const result = await websim.imageGen(generationParams);
        imageUrl = result.url;
        pipeline.log("websim", "success");
      } catch (e) {
        pipeline.log("websim", "failed", e.message);
      }
    }

    // Step 2: Paid API (if configured)
    if (
      !imageUrl &&
      apiSettings &&
      apiSettings.image &&
      apiSettings.image.provider &&
      apiSettings.image.provider !== "websim"
    ) {
      // In Secure Proxy mode the key is server-side, so no local key required.
      const isProxyMode = apiSettings?.providerMode === "proxy";
      if (
        apiSettings.image.paidApi &&
        (apiSettings.image.paidApiKey || isProxyMode)
      ) {
        pipeline.log(apiSettings.image.paidApi + " (paid)", "attempting");
        try {
          imageUrl = await fetchImageAIExternal({
            provider: apiSettings.image.paidApi,
            apiKey: apiSettings.image.paidApiKey,
            prompt,
            aspectRatio: aspectRatio,
            referenceImages: requestedReferenceUrls,
          });
          if (imageUrl) {
            pipeline.log(apiSettings.image.paidApi + " (paid)", "success");
          }
        } catch (e) {
          pipeline.log(
            apiSettings.image.paidApi + " (paid)",
            "failed",
            e.message,
          );
          if (requestedReferenceUrls.length) throw e;
        }
      } else {
        pipeline.log("paid API", "skip", "not configured");
      }

      // Step 3: Free API (if paid failed or not configured)
      // Note: pollinations is free with no API key required
      const isFreeNoKeyProvider = apiSettings.image.freeApi === "pollinations";
      if (
        !imageUrl &&
        apiSettings.image.freeApi &&
        (apiSettings.image.freeApiKey || isFreeNoKeyProvider)
      ) {
        pipeline.log(apiSettings.image.freeApi + " (free)", "attempting");
        try {
          imageUrl = await fetchImageAIExternal({
            provider: apiSettings.image.freeApi,
            apiKey: apiSettings.image.freeApiKey || "", // Pollinations doesn't need a key
            prompt,
            aspectRatio: aspectRatio,
            referenceImages: requestedReferenceUrls,
          });
          if (imageUrl) {
            pipeline.log(apiSettings.image.freeApi + " (free)", "success");
          }
        } catch (e) {
          pipeline.log(
            apiSettings.image.freeApi + " (free)",
            "failed",
            e.message,
          );
          if (requestedReferenceUrls.length) throw e;
        }
      } else if (!imageUrl) {
        pipeline.log("free API", "skip", "not configured");
      }
    }

    // Show pipeline summary
    pipeline.summary();

    if (!imageUrl)
      throw new Error(
        "No available image AI provider. Configure in API Settings.",
      );

    currentGeneratedImageUrl = imageUrl;
    aiImageOutput.innerHTML = `<img src="${currentGeneratedImageUrl}" alt="AI Generated Image">`;
    aiImageOutput.classList.remove("loading");
    aiImageOutput.classList.remove("error");
    delete aiImageOutput.dataset.status;
    setAiLabLoadingState(
      aiImageOutput,
      aiImageStatus,
      addAiImageToLibraryBtn,
      false,
    );
    addAiImageToLibraryBtn?.classList.remove("hidden");
    viewFullImageBtn?.classList.remove("hidden");
  } catch (error) {
    pipeline.summary();
    console.error("AI Image Generation Error:", error);
    aiImageOutput.classList.remove("loading");
    aiImageOutput.classList.add("error");
    aiImageOutput.dataset.status = "Error";
    setAiLabLoadingState(
      aiImageOutput,
      aiImageStatus,
      addAiImageToLibraryBtn,
      false,
      "Error: " + error.message,
      true,
    );
  }
}

function getEnhancedPrompt(basePrompt) {
  if (!basePrompt) return "";

  let enhancedPrompt = basePrompt;

  // Add style preset if selected
  const style = aiStylePreset?.value;
  if (style) {
    const styleMap = {
      photorealistic: "photorealistic, high quality photography",
      illustration: "digital illustration, vector art style",
      cartoon: "cartoon style, animated, colorful",
      anime: "anime style, manga art",
      "pixel-art": "8-bit pixel art style, retro gaming",
      "oil-painting": "oil painting style, traditional art",
      watercolor: "watercolor painting, soft colors",
      sketch: "pencil sketch, hand-drawn style",
    };
    if (styleMap[style]) {
      enhancedPrompt += `, ${styleMap[style]}`;
    }
  }

  // Add quality modifiers
  const quality = aiQualityLevel?.value;
  if (quality === "hd") {
    enhancedPrompt += ", high resolution, detailed";
  } else if (quality === "ultra") {
    enhancedPrompt +=
      ", ultra high resolution, extremely detailed, masterpiece";
  }

  return enhancedPrompt;
}

async function convertToDataUrl(url) {
  // If already a data URL, return as-is
  if (url.startsWith("data:")) {
    return url;
  }

  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.warn("Fetch failed, trying canvas approach:", e);
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL("image/png"));
        } catch (canvasError) {
          resolve(url);
        }
      };
      img.onerror = () => resolve(url);
      img.src = url;
    });
  }
}

// Temporary storage for library modal images
let _libraryModalImages = [];
let _librarySelectMode = "multiref";

// Get images from the clipboard library
function getLibraryImages() {
  const images = [];

  // Method 1: Get from stored icons (localStorage)
  try {
    const storedIcons = getStoredIcons
      ? getStoredIcons()
      : JSON.parse(localStorage.getItem("iconLibrary") || "[]");
    storedIcons.forEach((icon, i) => {
      if (icon.encrypted) return;
      const mediaType =
        icon.mediaType || getMediaType?.(icon.dataUrl) || "image";
      if (mediaType === "image" && icon.dataUrl) {
        images.push({
          url: icon.dataUrl,
          name: icon.name || `Library image ${i + 1}`,
        });
      }
    });
  } catch (e) {
    console.warn("Failed to load from localStorage:", e);
  }

  // Method 2: Get from DOM elements as fallback
  const items = document.querySelectorAll(
    '#iconLibrary .library-item[data-type="image"]',
  );
  items.forEach((item, i) => {
    const content = item.dataset.content;
    if (content && !item.dataset.encrypted) {
      const alreadyAdded = images.some((img) => img.url === content);
      if (!alreadyAdded) {
        images.push({
          url: content,
          name: item.dataset.name || `Asset ${i + 1}`,
        });
      }
    }
  });

  // Method 3: Check cloudinary assets if available
  if (window.cloudinaryAssets) {
    window.cloudinaryAssets.forEach((asset) => {
      if (asset.resource_type === "image") {
        images.push({ url: asset.secure_url, name: asset.public_id });
      }
    });
  }

  console.log(`📚 Found ${images.length} images in library`);
  return images;
}

// Add image to clipboard library
async function addToClipboardLibrary(imageUrl, name) {
  try {
    if (typeof addIconFromUrl === "function") {
      await addIconFromUrl(imageUrl);
      console.log(`Added to library: ${name}`);
      return true;
    }
    if (
      typeof addIconToStorage === "function" &&
      imageUrl.startsWith("data:")
    ) {
      addIconToStorage(imageUrl);
      console.log(`Added to library: ${name}`);
      return true;
    }
    console.warn("No library add function available");
    return false;
  } catch (error) {
    console.error("Failed to add to library:", error);
    return false;
  }
}

// --- Image Input Handlers ---

// Multi-reference images storage for image input tab
let multiRefImages = [];

function switchAiInputTab(inputType) {
  document.querySelectorAll(".ai-input-tab-btn").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-input-type") === inputType,
    );
  });

  document.querySelectorAll(".ai-input-tab-content").forEach((content) => {
    content.classList.remove("active");
  });

  const targetTab = document.getElementById(
    `ai${inputType.charAt(0).toUpperCase() + inputType.slice(1)}InputTab`,
  );
  targetTab?.classList.add("active");
}

const MAX_AI_REFERENCE_IMAGES = 2;

function getAvailableAiReferenceSlots() {
  return Math.max(0, MAX_AI_REFERENCE_IMAGES - multiRefImages.length);
}

function handleAiImageSelect(e) {
  if (!e.target?.files?.length) return;
  const images = Array.from(e.target.files).filter((file) =>
    file.type.startsWith("image/"),
  );
  const available = getAvailableAiReferenceSlots();
  images.slice(0, available).forEach(handleAiImageFile);
  if (images.length > available) {
    showToast("Only 2 reference images can be used.", "warning");
  }
  e.target.value = "";
}

function handleAiImageFile(file) {
  if (!file || !file.type.startsWith("image/")) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const dataUrl = e.target?.result;
    addMultiRefImage({ url: dataUrl, name: file.name });
  };
  reader.onerror = () =>
    setAiStatus(aiImageStatus, "Error reading file.", true);
  reader.readAsDataURL(file);
}

function addMultiRefImage(imageData) {
  if (!imageData?.url) return false;
  if (multiRefImages.some((image) => image.url === imageData.url)) {
    showToast("That reference image is already loaded.", "warning");
    return false;
  }
  if (multiRefImages.length >= MAX_AI_REFERENCE_IMAGES) {
    showToast("Only 2 reference images can be used.", "warning");
    return false;
  }

  multiRefImages.push(imageData);
  currentReferenceImageUrl = multiRefImages[0]?.url || null;
  renderMultiRefGrid();
  return true;
}

function renderMultiRefGrid() {
  const grid = document.getElementById("aiRefPreviewGrid");
  if (!grid) return;

  grid.innerHTML = multiRefImages
    .map(
      (img, index) =>
        '<div class="ai-ref-preview-item" data-index="' +
        index +
        '" title="' +
        escapeHtml(img.name || "Reference " + (index + 1)) +
        '">' +
        '<img src="' +
        escapeHtml(img.url) +
        '" alt="' +
        escapeHtml(img.name || "Reference") +
        '">' +
        '<button type="button" class="remove-ref-btn" data-remove-ref="' +
        index +
        '" aria-label="Remove reference image">×</button>' +
        "</div>",
    )
    .join("");

  grid.querySelectorAll("[data-remove-ref]").forEach((button) => {
    button.addEventListener("click", () => {
      removeMultiRef(Number(button.dataset.removeRef));
    });
  });
}

function removeMultiRef(index) {
  if (!Number.isInteger(index)) return;
  multiRefImages.splice(index, 1);
  currentReferenceImageUrl = multiRefImages[0]?.url || null;
  renderMultiRefGrid();
}

function clearAllRefs() {
  multiRefImages = [];
  currentReferenceImageUrl = null;
  renderMultiRefGrid();
  const urlInput = document.getElementById("cloudinaryUrlInput");
  if (urlInput) urlInput.value = "";
}

function addRefFromUrl() {
  const urlInput = document.getElementById("cloudinaryUrlInput");
  if (!urlInput) return;

  const url = urlInput.value.trim();
  if (!url) {
    showToast("Please enter an image URL");
    return;
  }
  if (
    !url.startsWith("http://") &&
    !url.startsWith("https://") &&
    !url.startsWith("data:")
  ) {
    showToast("Invalid URL format");
    return;
  }

  let name = "Reference";
  try {
    const urlObject = new URL(url);
    const filename = urlObject.pathname.split("/").pop();
    if (filename) name = filename.replace(/\.[^.]+$/, "");
  } catch {
    // Data URLs keep the generic label.
  }

  if (addMultiRefImage({ url, name })) {
    urlInput.value = "";
    showToast("Reference added");
  }
}

// Load references from library
function loadRefFromLibrary() {
  _librarySelectMode = "multiref";
  _libraryModalImages = getLibraryImages();

  if (_libraryModalImages.length === 0) {
    showToast("No images in library.");
    return;
  }

  const modal = document.createElement("div");
  modal.className = "ai-library-modal";
  modal.id = "aiLibraryModal";
  modal.innerHTML = `
        <div class="ai-library-modal-content">
            <div class="ai-library-modal-header">
                <h4>📚 Select Reference Images (${_libraryModalImages.length})</h4>
                <button class="ai-library-modal-close" onclick="closeLibraryModal()">×</button>
            </div>
            <div class="ai-library-modal-grid" id="libraryModalGrid"></div>
            <div class="ai-library-modal-footer">
                <span id="librarySelectionCount" style="font-size: 0.75rem; color: #888;">0 selected</span>
                <button class="ai-library-cancel-btn" onclick="closeLibraryModal()">Cancel</button>
                <button class="ai-library-select-btn" onclick="addSelectedMultiRefs()">Add Selected</button>
            </div>
        </div>
    `;
  document.body.appendChild(modal);

  const grid = document.getElementById("libraryModalGrid");
  _libraryModalImages.forEach((img, i) => {
    const item = document.createElement("div");
    item.className = "ai-library-item";
    item.dataset.index = i;
    item.title = img.name || `Image ${i + 1}`;

    const imgEl = document.createElement("img");
    imgEl.src = img.url;
    imgEl.alt = img.name || "Library image";
    imgEl.onerror = () => {
      item.style.display = "none";
    };

    item.appendChild(imgEl);
    item.addEventListener("click", () => {
      item.classList.toggle("selected");
      const count = document.querySelectorAll(
        "#libraryModalGrid .ai-library-item.selected",
      ).length;
      document.getElementById("librarySelectionCount").textContent =
        `${count} selected`;
    });

    grid.appendChild(item);
  });
}

// Add selected images from library to multi-ref
function addSelectedMultiRefs() {
  const selected = Array.from(
    document.querySelectorAll(
      "#libraryModalGrid .ai-library-item.selected",
    ),
  );
  const available = getAvailableAiReferenceSlots();

  if (!selected.length) {
    showToast("Please select at least one image");
    return;
  }
  if (!available) {
    showToast("Only 2 reference images can be used.", "warning");
    closeLibraryModal();
    return;
  }

  let addedCount = 0;
  selected.slice(0, available).forEach((item) => {
    const image = _libraryModalImages[Number(item.dataset.index)];
    if (
      image &&
      addMultiRefImage({ url: image.url, name: image.name })
    ) {
      addedCount++;
    }
  });

  closeLibraryModal();
  showToast(
    "Added " +
      addedCount +
      " reference image(s)" +
      (selected.length > available ? " · limited to 2 total" : ""),
  );
}

// Load references from Cloudinary
function loadRefFromCloudinary() {
  // Check if cloudinary assets are available
  if (!window.cloudinaryAssets || window.cloudinaryAssets.length === 0) {
    showToast(
      "No Cloudinary assets available. Load them in the Cloudinary Manager first.",
    );
    return;
  }

  const images = window.cloudinaryAssets.filter(
    (a) => a.resource_type === "image",
  );
  if (images.length === 0) {
    showToast("No images found in Cloudinary assets.");
    return;
  }

  _librarySelectMode = "cloudinary";
  _libraryModalImages = images.map((a) => ({
    url: a.secure_url,
    name: a.public_id,
  }));

  const modal = document.createElement("div");
  modal.className = "ai-library-modal";
  modal.id = "aiLibraryModal";
  modal.innerHTML = `
        <div class="ai-library-modal-content">
            <div class="ai-library-modal-header">
                <h4>☁️ Select from Cloudinary (${_libraryModalImages.length})</h4>
                <button class="ai-library-modal-close" onclick="closeLibraryModal()">×</button>
            </div>
            <div class="ai-library-modal-grid" id="libraryModalGrid"></div>
            <div class="ai-library-modal-footer">
                <span id="librarySelectionCount" style="font-size: 0.75rem; color: #888;">0 selected</span>
                <button class="ai-library-cancel-btn" onclick="closeLibraryModal()">Cancel</button>
                <button class="ai-library-select-btn" onclick="addSelectedMultiRefs()">Add Selected</button>
            </div>
        </div>
    `;
  document.body.appendChild(modal);

  const grid = document.getElementById("libraryModalGrid");
  _libraryModalImages.forEach((img, i) => {
    const item = document.createElement("div");
    item.className = "ai-library-item";
    item.dataset.index = i;
    item.title = img.name || `Image ${i + 1}`;

    const imgEl = document.createElement("img");
    imgEl.src = img.url;
    imgEl.alt = img.name || "Cloudinary image";
    imgEl.onerror = () => {
      item.style.display = "none";
    };

    item.appendChild(imgEl);
    item.addEventListener("click", () => {
      item.classList.toggle("selected");
      const count = document.querySelectorAll(
        "#libraryModalGrid .ai-library-item.selected",
      ).length;
      document.getElementById("librarySelectionCount").textContent =
        `${count} selected`;
    });

    grid.appendChild(item);
  });
}

// Sync all available assets from Library and Cloudinary
function syncAllAssets() {
  const allImages = [];

  // Get Library images
  const libraryImages = getLibraryImages();
  libraryImages.forEach((img) => {
    if (!allImages.some((existing) => existing.url === img.url)) {
      allImages.push({ ...img, source: "library" });
    }
  });

  // Get Cloudinary images
  if (window.cloudinaryAssets) {
    window.cloudinaryAssets
      .filter((a) => a.resource_type === "image")
      .forEach((asset) => {
        const url = asset.secure_url;
        if (!allImages.some((existing) => existing.url === url)) {
          allImages.push({ url, name: asset.public_id, source: "cloudinary" });
        }
      });
  }

  if (allImages.length === 0) {
    showToast(
      "No assets found. Add images to Library or load Cloudinary assets first.",
    );
    return;
  }

  _librarySelectMode = "sync";
  _libraryModalImages = allImages;

  const modal = document.createElement("div");
  modal.className = "ai-library-modal";
  modal.id = "aiLibraryModal";
  modal.innerHTML = `
        <div class="ai-library-modal-content">
            <div class="ai-library-modal-header">
                <h4>🔄 All Assets (${allImages.length})</h4>
                <button class="ai-library-modal-close" onclick="closeLibraryModal()">×</button>
            </div>
            <div style="display: flex; gap: 8px; padding: 8px 16px; font-size: 0.7rem; color: #888; border-bottom: 1px solid var(--border-color);">
                <span>📚 Library: ${libraryImages.length}</span>
                <span>☁️ Cloudinary: ${allImages.length - libraryImages.length}</span>
            </div>
            <div class="ai-library-modal-grid" id="libraryModalGrid"></div>
            <div class="ai-library-modal-footer">
                <span id="librarySelectionCount" style="font-size: 0.75rem; color: #888;">0 selected</span>
                <button class="ai-library-cancel-btn" onclick="selectAllSyncAssets()">Select All</button>
                <button class="ai-library-select-btn" onclick="addSelectedMultiRefs()">Add Selected</button>
            </div>
        </div>
    `;
  document.body.appendChild(modal);

  const grid = document.getElementById("libraryModalGrid");
  _libraryModalImages.forEach((img, i) => {
    const item = document.createElement("div");
    item.className = "ai-library-item";
    item.dataset.index = i;
    item.title = `${img.name || "Image " + (i + 1)} (${img.source})`;

    const imgEl = document.createElement("img");
    imgEl.src = img.url;
    imgEl.alt = img.name || "Asset";
    imgEl.onerror = () => {
      item.style.display = "none";
    };

    // Add source indicator
    const sourceIcon = document.createElement("span");
    sourceIcon.style.cssText =
      "position:absolute;bottom:2px;right:2px;font-size:10px;background:rgba(0,0,0,0.6);padding:1px 3px;border-radius:3px;";
    sourceIcon.textContent = img.source === "cloudinary" ? "☁️" : "📚";

    item.appendChild(imgEl);
    item.appendChild(sourceIcon);
    item.style.position = "relative";

    item.addEventListener("click", () => {
      item.classList.toggle("selected");
      const count = document.querySelectorAll(
        "#libraryModalGrid .ai-library-item.selected",
      ).length;
      document.getElementById("librarySelectionCount").textContent =
        `${count} selected`;
    });

    grid.appendChild(item);
  });
}

// Select all assets in sync modal
function selectAllSyncAssets() {
  const items = document.querySelectorAll("#libraryModalGrid .ai-library-item");
  const allSelected = Array.from(items).every((item) =>
    item.classList.contains("selected"),
  );

  items.forEach((item) => {
    if (allSelected) {
      item.classList.remove("selected");
    } else {
      item.classList.add("selected");
    }
  });

  const count = document.querySelectorAll(
    "#libraryModalGrid .ai-library-item.selected",
  ).length;
  document.getElementById("librarySelectionCount").textContent =
    `${count} selected`;
}

// Get all multi-reference URLs for AI generation
function getMultiRefUrls() {
  return multiRefImages
    .slice(0, MAX_AI_REFERENCE_IMAGES)
    .map((img) => img.url);
}

function handleAiDragOver(e) {
  e.preventDefault();
  aiImageDropzone?.classList.add("dragover");
}

function handleAiDragLeave() {
  aiImageDropzone?.classList.remove("dragover");
}

function handleAiDrop(e) {
  e.preventDefault();
  aiImageDropzone?.classList.remove("dragover");
  if (e.dataTransfer.files.length > 0) {
    const images = Array.from(e.dataTransfer.files).filter((file) =>
      file.type.startsWith("image/"),
    );
    const available = getAvailableAiReferenceSlots();
    images.slice(0, available).forEach(handleAiImageFile);
    if (!images.length) {
      setAiStatus(aiImageStatus, "Please drop image files.", true);
    } else if (images.length > available) {
      showToast("Only 2 reference images can be used.", "warning");
    }
  }
}

function handleAiPasteImage(e) {
  const activeTab = document.querySelector(".ai-input-tab-content.active");
  if (activeTab?.id === "aiImageInputTab") {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.includes("image")) {
        const blob = items[i].getAsFile();
        if (blob) {
          handleAiImageFile(blob);
          e.preventDefault();
          break;
        }
      }
    }
  }
}

async function handleLoadImageLink() {
  const linkUrl = aiImageLinkInput?.value.trim();
  if (!linkUrl) {
    setAiStatus(aiImageStatus, "Please enter an image URL.", true);
    return;
  }

  setAiStatus(aiImageStatus, "Loading image...");

  try {
    const img = new Image();
    img.crossOrigin = "anonymous";

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Failed to load image"));
      img.src = linkUrl;
    });

    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      currentReferenceImageUrl = canvas.toDataURL("image/png");
    } catch (e) {
      currentReferenceImageUrl = linkUrl;
    }

    if (aiPreviewImg && aiImagePreview) {
      aiPreviewImg.src = currentReferenceImageUrl;
      aiImagePreview.style.display = "block";
    }
    setAiStatus(aiImageStatus, "Image loaded successfully!");
  } catch (error) {
    currentReferenceImageUrl = linkUrl;
    if (aiPreviewImg && aiImagePreview) {
      aiPreviewImg.src = linkUrl;
      aiImagePreview.style.display = "block";
    }
    setAiStatus(aiImageStatus, "Image set (may have CORS limitations)");
  }
}

function clearReferenceImage() {
  currentReferenceImageUrl = null;
  if (aiPreviewImg) aiPreviewImg.src = "";
  if (aiImagePreview) aiImagePreview.style.display = "none";
  if (aiImageDropzone) aiImageDropzone.style.display = "";
  if (aiImageInput) aiImageInput.value = "";
  if (aiImageLinkInput) aiImageLinkInput.value = "";
}

// AI Text Generator Presets - Global for onclick handlers
window.applyAiPreset = function (preset) {
  const tempSlider = document.getElementById("aiTemperature");
  const tempValue = document.getElementById("tempValue");
  const maxTokens = document.getElementById("aiMaxTokens");
  const tone = document.getElementById("aiTone");

  const presets = {
    precise: { temp: 0.2, tokens: "512", tone: "professional" },
    balanced: { temp: 0.7, tokens: "512", tone: "" },
    creative: { temp: 1.2, tokens: "1024", tone: "creative" },
    story: { temp: 0.9, tokens: "2048", tone: "creative" },
  };

  if (presets[preset]) {
    const p = presets[preset];
    if (tempSlider) {
      tempSlider.value = p.temp;
    }
    if (tempValue) {
      tempValue.textContent = p.temp;
    }
    if (maxTokens) {
      maxTokens.value = p.tokens;
    }
    if (tone) {
      tone.value = p.tone;
    }
  }
};

// Toggle AI Lab Settings Panel
function toggleAiLabSettings() {
  const content = document.getElementById("aiLabSettingsContent");
  const toggle = document.getElementById("aiLabSettingsToggle");
  const arrow = toggle?.querySelector(".settings-arrow");

  const isExpanded = content?.style.display === "block";
  if (content) {
    content.style.display = isExpanded ? "none" : "block";
  }
  if (toggle) {
    toggle.classList.toggle("expanded", !isExpanded);
  }
  if (arrow) {
    arrow.style.transform = isExpanded ? "rotate(0deg)" : "rotate(180deg)";
  }
}

function toggleAiSettings() {
  const isExpanded = aiSettingsContent?.style.display === "block";
  if (aiSettingsContent) {
    aiSettingsContent.style.display = isExpanded ? "none" : "block";
  }

  const arrow = aiSettingsToggle?.querySelector(".settings-arrow");
  if (arrow) {
    arrow.style.transform = isExpanded ? "rotate(0deg)" : "rotate(180deg)";
  }
}

function handleViewFullImage() {
  if (!currentGeneratedImageUrl) {
    setAiStatus(aiImageStatus, "No generated image to view.", true);
    return;
  }

  // Try to get the already-loaded image from the preview (avoids CORS issues)
  const previewImg = aiImageOutput?.querySelector("img");
  if (previewImg && previewImg.complete && previewImg.naturalWidth > 0) {
    // Use the already-loaded image element directly
    openImageEditorModalWithImage(previewImg);
  } else {
    // Fallback to URL loading (may have CORS issues)
    openImageEditorModal(currentGeneratedImageUrl);
  }
}

// ===== AI Image Editor Modal =====
let imageEditorState = {
  canvas: null,
  ctx: null,
  originalImage: null,
  cleanCanvas: null,
  currentImageUrl: null,
  sourceWidth: 0,
  sourceHeight: 0,
  isSelecting: false,
  selectionStart: null,
  selectionEnd: null,
  hasSelection: false,
  previousSelection: null, // For undo
  libraryRef: null,
  lastEdit: null,
};
let currentAiImageLibraryRef = null;

function initializeImageEditorSource(image, imageUrl) {
  const canvas = imageEditorState.canvas;
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error("The selected image has no drawable dimensions.");
  const cleanCanvas = document.createElement("canvas");
  cleanCanvas.width = width;
  cleanCanvas.height = height;
  cleanCanvas.getContext("2d").drawImage(image, 0, 0, width, height);
  canvas.width = width;
  canvas.height = height;
  imageEditorState.originalImage = image;
  imageEditorState.cleanCanvas = cleanCanvas;
  imageEditorState.currentImageUrl = imageUrl;
  imageEditorState.sourceWidth = width;
  imageEditorState.sourceHeight = height;
  imageEditorState.libraryRef = currentAiImageLibraryRef;
  imageEditorState.lastEdit = null;
  imageEditorState.ctx.drawImage(cleanCanvas, 0, 0);
  clearImageSelection();
}

// Open editor with an already-loaded image element (no CORS issues)
function openImageEditorModalWithImage(imgElement) {
  const modal = document.getElementById("imageEditorModal");
  const canvas = document.getElementById("imageEditorCanvas");

  if (!modal || !canvas) return;

  imageEditorState.canvas = canvas;
  imageEditorState.ctx = canvas.getContext("2d");
  initializeImageEditorSource(imgElement, imgElement.src);

  modal.style.display = "flex";
  setupImageEditorEvents();

  console.log("🎨 Image editor opened with preloaded image");
}

// Open editor by loading from URL (may have CORS issues with some providers)
function openImageEditorModal(imageUrl) {
  const modal = document.getElementById("imageEditorModal");
  const canvas = document.getElementById("imageEditorCanvas");

  if (!modal || !canvas) return;

  imageEditorState.canvas = canvas;
  imageEditorState.ctx = canvas.getContext("2d");
  imageEditorState.currentImageUrl = imageUrl;

  // Load image
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    initializeImageEditorSource(img, imageUrl);
  };
  img.onerror = () => {
    console.error("Failed to load image for editor");
    setAiStatus(aiImageStatus, "Failed to load image for editing.", true);
  };
  img.src = imageUrl;

  modal.style.display = "flex";
  setupImageEditorEvents();
}

function closeImageEditorModal() {
  const modal = document.getElementById("imageEditorModal");
  if (modal) {
    modal.style.display = "none";
  }
  clearImageSelection();
}

function setupImageEditorEvents() {
  const canvas = document.getElementById("imageEditorCanvas");
  const closeBtn = document.getElementById("closeImageEditorBtn");
  const undoBtn = document.getElementById("undoSelectionBtn");
  const clearBtn = document.getElementById("clearSelectionBtn");
  const downloadBtn = document.getElementById("downloadEditedBtn");
  const applyBtn = document.getElementById("applyEditBtn");
  const promptInput = document.getElementById("imageEditPrompt");
  const modal = document.getElementById("imageEditorModal");

  // Remove old listeners
  canvas.onmousedown = null;
  canvas.onmousemove = null;
  canvas.onmouseup = null;
  canvas.onmouseleave = null;

  // Canvas selection events
  canvas.onmousedown = startSelection;
  canvas.onmousemove = updateSelection;
  canvas.onmouseup = endSelection;
  canvas.onmouseleave = endSelection;

  // Touch events for mobile
  canvas.ontouchstart = (e) => {
    e.preventDefault();
    startSelection(e.touches[0]);
  };
  canvas.ontouchmove = (e) => {
    e.preventDefault();
    updateSelection(e.touches[0]);
  };
  canvas.ontouchend = endSelection;

  // Button events
  closeBtn.onclick = closeImageEditorModal;
  undoBtn.onclick = undoSelection;
  clearBtn.onclick = clearImageSelection;
  downloadBtn.onclick = downloadEditedImage;
  applyBtn.onclick = applyImageEdit;

  // Enter key to apply
  promptInput.onkeypress = (e) => {
    if (e.key === "Enter" && imageEditorState.hasSelection) {
      applyImageEdit();
    }
  };

  // Close on background click
  modal.onclick = (e) => {
    if (e.target === modal) {
      closeImageEditorModal();
    }
  };

  // Escape to close
  document.addEventListener("keydown", handleEditorEscape);
}

function handleEditorEscape(e) {
  if (e.key === "Escape") {
    const modal = document.getElementById("imageEditorModal");
    if (modal && modal.style.display === "flex") {
      closeImageEditorModal();
      document.removeEventListener("keydown", handleEditorEscape);
    }
  }
}

function startSelection(e) {
  const canvas = imageEditorState.canvas;

  imageEditorState.isSelecting = true;
  imageEditorState.previousSelection = imageEditorState.hasSelection
    ? {
        start: { ...imageEditorState.selectionStart },
        end: { ...imageEditorState.selectionEnd },
      }
    : null;

  imageEditorState.selectionStart = pointerToImagePoint(
    e,
    canvas,
    imageEditorState.sourceWidth,
    imageEditorState.sourceHeight,
  );
  imageEditorState.selectionEnd = { ...imageEditorState.selectionStart };
}

function updateSelection(e) {
  if (!imageEditorState.isSelecting) return;

  imageEditorState.selectionEnd = pointerToImagePoint(
    e,
    imageEditorState.canvas,
    imageEditorState.sourceWidth,
    imageEditorState.sourceHeight,
  );

  drawSelectionOverlay();
}

function endSelection() {
  if (!imageEditorState.isSelecting) return;

  imageEditorState.isSelecting = false;

  // Check if selection is big enough
  const width = Math.abs(
    imageEditorState.selectionEnd.x - imageEditorState.selectionStart.x,
  );
  const height = Math.abs(
    imageEditorState.selectionEnd.y - imageEditorState.selectionStart.y,
  );

  if (width > 10 && height > 10) {
    imageEditorState.hasSelection = true;
    updateSelectionUI(true);
  } else {
    // Too small, clear it
    clearImageSelection();
  }
}

function drawSelectionOverlay() {
  const { ctx, canvas, cleanCanvas, selectionStart, selectionEnd } =
    imageEditorState;

  ctx.drawImage(cleanCanvas, 0, 0, canvas.width, canvas.height);

  // Draw selection rectangle
  const x = Math.min(selectionStart.x, selectionEnd.x);
  const y = Math.min(selectionStart.y, selectionEnd.y);
  const w = Math.abs(selectionEnd.x - selectionStart.x);
  const h = Math.abs(selectionEnd.y - selectionStart.y);

  // Dim outside selection
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.fillRect(0, 0, canvas.width, y); // Top
  ctx.fillRect(0, y + h, canvas.width, canvas.height - y - h); // Bottom
  ctx.fillRect(0, y, x, h); // Left
  ctx.fillRect(x + w, y, canvas.width - x - w, h); // Right

  // Draw selection border
  ctx.strokeStyle = "#00ff88";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);

  // Draw corner handles
  ctx.fillStyle = "#00ff88";
  const handleSize = 8;
  ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize);
  ctx.fillRect(
    x + w - handleSize / 2,
    y - handleSize / 2,
    handleSize,
    handleSize,
  );
  ctx.fillRect(
    x - handleSize / 2,
    y + h - handleSize / 2,
    handleSize,
    handleSize,
  );
  ctx.fillRect(
    x + w - handleSize / 2,
    y + h - handleSize / 2,
    handleSize,
    handleSize,
  );
}

function updateSelectionUI(hasSelection) {
  const undoBtn = document.getElementById("undoSelectionBtn");
  const clearBtn = document.getElementById("clearSelectionBtn");
  const applyBtn = document.getElementById("applyEditBtn");
  const promptInput = document.getElementById("imageEditPrompt");
  const selectionInfo = document.getElementById("selectionInfo");

  undoBtn.disabled = !imageEditorState.previousSelection;
  clearBtn.disabled = !hasSelection;
  applyBtn.disabled = !hasSelection;
  promptInput.disabled = !hasSelection;

  if (hasSelection) {
    const { selectionStart, selectionEnd, sourceWidth, sourceHeight } = imageEditorState;
    const selection = selectionFromPoints(selectionStart, selectionEnd, sourceWidth, sourceHeight);
    const { w, h } = selection;
    selectionInfo.textContent = `Selected area: ${w} × ${h} pixels`;
    selectionInfo.classList.add("has-selection");
    promptInput.focus();
  } else {
    selectionInfo.textContent =
      "Click and drag on the image to select an area to edit";
    selectionInfo.classList.remove("has-selection");
  }
}

function clearImageSelection() {
  const { ctx, canvas, cleanCanvas } = imageEditorState;

  if (ctx && cleanCanvas) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(cleanCanvas, 0, 0, canvas.width, canvas.height);
  }

  imageEditorState.hasSelection = false;
  imageEditorState.selectionStart = null;
  imageEditorState.selectionEnd = null;
  updateSelectionUI(false);
}

function undoSelection() {
  if (imageEditorState.previousSelection) {
    imageEditorState.selectionStart = imageEditorState.previousSelection.start;
    imageEditorState.selectionEnd = imageEditorState.previousSelection.end;
    imageEditorState.hasSelection = true;
    imageEditorState.previousSelection = null;
    drawSelectionOverlay();
    updateSelectionUI(true);
  }
}

function downloadEditedImage() {
  const canvas = imageEditorState.cleanCanvas;
  if (!canvas) return;

  // Create download link
  const link = document.createElement("a");
  link.download = `ai-edited-image-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function imageAspectFromDimensions(width, height) {
  const ratio = width / height;
  return ratio > 1.1 ? "16:9" : ratio < 0.9 ? "9:16" : "1:1";
}

function loadEditableImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The edited image could not be decoded."));
    image.src = url;
  });
}

function getSelectedImageEditConfig() {
  const rawSettings = loadApiSettings();
  const settings = convertApiSettingsToLegacyFormat(rawSettings);
  const provider = settings?.image?.paidApi || settings?.image?.freeApi || "";
  if (!isOpenAIImageProvider(provider)) {
    throw new Error(`Masked editing is not supported by the selected provider "${provider || "not configured"}". Select OpenAI in API Settings.`);
  }
  const model = getSelectedOpenAIImageModel(provider, rawSettings);
  if (!supportsOpenAIReferenceImages(model)) {
    throw new Error(`The selected model "${model}" does not support masked image editing.`);
  }
  let apiKey = settings?.image?.paidApi === provider
    ? settings?.image?.paidApiKey
    : settings?.image?.freeApiKey;
  if (apiKey && typeof ApiKeyEncryption !== "undefined" && ApiKeyEncryption.isEncrypted(apiKey)) {
    apiKey = ApiKeyEncryption.decrypt(apiKey);
  }
  const mode = getProviderMode(rawSettings);
  if (mode !== "proxy" && !apiKey) throw new Error("No Local BYOK OpenAI API key is configured for image editing.");
  return { rawSettings, provider, model, mode, apiKey: apiKey || "" };
}

async function requestSelectedImageEdit({ sourceBlob, maskBlob, prompt, width, height }) {
  const config = getSelectedImageEditConfig();
  const size = getOpenAIImageSize(imageAspectFromDimensions(width, height));
  const quality = getOpenAIImageQuality();
  let response;
  if (config.mode === "proxy") {
    const proxyBase = String(config.rawSettings?.proxyBaseUrl || "").trim();
    const proxyToken = String(config.rawSettings?.smrtProxyToken || "").trim();
    const endpoint = proxyBase
      ? `${proxyBase.replace(/\/$/, "")}/api/openai-image`
      : "/api/openai-image";
    const body = {
      prompt,
      model: config.model,
      n: 1,
      size,
      quality,
      output_format: "png",
      sourceImage: { data_url: await blobToDataUrl(sourceBlob), filename: "source.png", mime_type: "image/png" },
      mask: { data_url: await blobToDataUrl(maskBlob), filename: "mask.png", mime_type: "image/png" },
    };
    if (OPENAI_INPUT_FIDELITY_MODELS.has(config.model)) body.input_fidelity = "high";
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(proxyToken ? { "x-smrt-token": proxyToken } : {}),
      },
      body: JSON.stringify(body),
    });
  } else {
    const formData = new FormData();
    formData.append("image[]", sourceBlob, "source.png");
    formData.append("mask", maskBlob, "mask.png");
    formData.append("prompt", prompt);
    formData.append("model", config.model);
    formData.append("n", "1");
    formData.append("size", size);
    formData.append("quality", quality);
    formData.append("output_format", "png");
    if (OPENAI_INPUT_FIDELITY_MODELS.has(config.model)) formData.append("input_fidelity", "high");
    response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}` },
      body: formData,
    });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.error || `OpenAI image edit failed (${response.status}).`);
  }
  const url = getOpenAIImageResultUrl(data);
  if (!url) throw new Error("OpenAI returned no edited image payload.");
  return { url, provider: config.provider, model: config.model, apiKey: config.apiKey };
}

async function saveEditedImageToSharedLibrary(action, edit) {
  const prior = imageEditorState.libraryRef;
  const saveAsNew = action === "new";
  const result = await widgetsSharedLibrary.saveImage({
    blob: edit.resultBlob,
    sourceBlob: edit.sourceBlob,
    maskBlob: edit.maskBlob,
    label: saveAsNew ? "AI edited image" : prior?.label || "AI generated image",
    itemId: prior?.itemId || null,
    expectedItemRevision: prior?.itemRevision || null,
    saveAsNew,
    extension: {
      sourceAssetId: prior?.resultAssetId || prior?.sourceAssetId || null,
      imageEditor: {
        provider: edit.provider,
        model: edit.model,
        prompt: edit.prompt,
        pixelSelection: edit.selection,
        normalizedSelection: edit.normalizedSelection,
        parent: prior ? { itemId: prior.itemId, revision: prior.itemRevision } : null,
        createdAt: new Date().toISOString(),
      },
    },
  });
  currentAiImageLibraryRef = {
    itemId: result.item.id,
    itemRevision: result.item.revision,
    sourceAssetId: result.sourceAssetId,
    resultAssetId: result.resultAssetId,
    label: result.item.label,
  };
  imageEditorState.libraryRef = currentAiImageLibraryRef;
  return result;
}

async function applyImageEdit() {
  const promptInput = document.getElementById("imageEditPrompt");
  const applyBtn = document.getElementById("applyEditBtn");
  const prompt = promptInput?.value.trim();
  if (!prompt) return alert("Please describe what you want to change");
  if (!imageEditorState.hasSelection) return alert("Please select an area to edit");
  applyBtn.disabled = true;
  applyBtn.textContent = "⏳ Editing...";
  try {
    const { sourceWidth: width, sourceHeight: height, cleanCanvas } = imageEditorState;
    const selection = selectionFromPoints(imageEditorState.selectionStart, imageEditorState.selectionEnd, width, height);
    if (selection.w < 1 || selection.h < 1) throw new Error("The edit selection is empty.");
    const normalizedSelection = normalizeImageSelection(selection, width, height);
    const sourceBlob = await canvasToBlob(cleanCanvas);
    const maskCanvas = createAlphaMaskCanvas(width, height, selection);
    const maskBlob = await canvasToBlob(maskCanvas);
    const edited = await requestSelectedImageEdit({ sourceBlob, maskBlob, prompt, width, height });
    const editedImage = await loadEditableImage(edited.url);
    const composite = compositeImageSelection(cleanCanvas, editedImage, width, height, selection);
    const resultBlob = await canvasToBlob(composite);
    const resultUrl = await blobToDataUrl(resultBlob);
    imageEditorState.cleanCanvas = composite;
    imageEditorState.originalImage = composite;
    imageEditorState.currentImageUrl = resultUrl;
    imageEditorState.lastEdit = { ...edited, prompt, selection, normalizedSelection, sourceBlob, maskBlob, resultBlob };
    currentGeneratedImageUrl = resultUrl;
    aiImageOutput.innerHTML = `<img src="${resultUrl}" alt="AI Edited Image">`;
    clearImageSelection();
    promptInput.value = "";
    setAiStatus(aiImageStatus, "✅ Image edited successfully!");

    if (imageEditorState.libraryRef) {
      const action = await showAppActionDialog({
        title: "Save edited Library image",
        message: "The source asset stays immutable. Choose how this edited result should be stored.",
        actions: [
          { value: "update", label: "Update shared item", primary: true },
          { value: "new", label: "Save as new item" },
          { value: "cancel", label: "Cancel" },
        ],
      });
      if (action === "update" || action === "new") {
        try {
          await saveEditedImageToSharedLibrary(action, imageEditorState.lastEdit);
          setAiStatus(aiImageStatus, action === "update" ? "✅ Shared item updated" : "✅ Saved as a new shared item");
        } catch (libraryError) {
          setAiStatus(aiImageStatus, `Image edited, but Shared Library save failed: ${libraryError.message}`, true);
        }
      }
    }
  } catch (error) {
    console.error("Image edit error:", error);
    setAiStatus(aiImageStatus, `Image edit failed: ${error.message}`, true);
    const choice = await showAppActionDialog({
      title: "Masked edit failed",
      message: error.message,
      summary: "The current image was not changed.",
      actions: [
        { value: "generate", label: "Generate new image instead" },
        { value: "cancel", label: "Keep current image", primary: true },
      ],
    });
    if (choice === "generate") {
      try {
        const rawSettings = loadApiSettings();
        const settings = convertApiSettingsToLegacyFormat(rawSettings);
        const provider = settings?.image?.paidApi || settings?.image?.freeApi || "";
        let apiKey = settings?.image?.paidApi === provider
          ? settings?.image?.paidApiKey
          : settings?.image?.freeApiKey;
        if (apiKey && typeof ApiKeyEncryption !== "undefined" && ApiKeyEncryption.isEncrypted(apiKey)) {
          apiKey = ApiKeyEncryption.decrypt(apiKey);
        }
        const replacement = await fetchImageAIExternal({
          provider,
          apiKey: apiKey || "",
          prompt,
          aspectRatio: imageAspectFromDimensions(imageEditorState.sourceWidth, imageEditorState.sourceHeight),
        });
        currentAiImageLibraryRef = null;
        currentGeneratedImageUrl = replacement;
        aiImageOutput.innerHTML = `<img src="${replacement}" alt="AI Generated Replacement">`;
        const replacementImage = await loadEditableImage(replacement);
        initializeImageEditorSource(replacementImage, replacement);
        setAiStatus(aiImageStatus, "Generated a new image by explicit request.");
      } catch (generationError) {
        setAiStatus(aiImageStatus, `New image generation failed: ${generationError.message}`, true);
      }
    }
  } finally {
    applyBtn.disabled = !imageEditorState.hasSelection;
    applyBtn.textContent = "✨ Apply Edit";
  }
}

async function applyImageEditLegacy() {
  const promptInput = document.getElementById("imageEditPrompt");
  const applyBtn = document.getElementById("applyEditBtn");
  const prompt = promptInput?.value.trim();

  if (!prompt) {
    alert("Please describe what you want to change");
    return;
  }

  if (!imageEditorState.hasSelection) {
    alert("Please select an area to edit");
    return;
  }

  // Disable button during edit
  applyBtn.disabled = true;
  applyBtn.textContent = "⏳ Editing...";

  try {
    const { canvas, selectionStart, selectionEnd, scale, originalImage } =
      imageEditorState;

    // Get selection bounds in original image coordinates
    const x = Math.round(Math.min(selectionStart.x, selectionEnd.x) / scale);
    const y = Math.round(Math.min(selectionStart.y, selectionEnd.y) / scale);
    const w = Math.round(Math.abs(selectionEnd.x - selectionStart.x) / scale);
    const h = Math.round(Math.abs(selectionEnd.y - selectionStart.y) / scale);

    // Create a canvas for the mask (selection area)
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = originalImage.naturalWidth;
    maskCanvas.height = originalImage.naturalHeight;
    const maskCtx = maskCanvas.getContext("2d");

    // Draw black (masked) everywhere
    maskCtx.fillStyle = "black";
    maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);

    // Draw white (editable) in selection
    maskCtx.fillStyle = "white";
    maskCtx.fillRect(x, y, w, h);

    const maskDataUrl = maskCanvas.toDataURL("image/png");

    // Get original image as data URL
    const imgCanvas = document.createElement("canvas");
    imgCanvas.width = originalImage.naturalWidth;
    imgCanvas.height = originalImage.naturalHeight;
    const imgCtx = imgCanvas.getContext("2d");
    imgCtx.drawImage(originalImage, 0, 0);
    const imageDataUrl = imgCanvas.toDataURL("image/png");

    // Call the inpainting API
    const editedImageUrl = await callInpaintingAPI(
      imageDataUrl,
      maskDataUrl,
      prompt,
    );

    if (editedImageUrl) {
      // Update the image in editor
      const newImg = new Image();
      newImg.crossOrigin = "anonymous";
      newImg.onload = () => {
        imageEditorState.originalImage = newImg;
        imageEditorState.currentImageUrl = editedImageUrl;
        imageEditorState.ctx.drawImage(
          newImg,
          0,
          0,
          canvas.width,
          canvas.height,
        );

        // Update the main AI Lab output too
        currentGeneratedImageUrl = editedImageUrl;
        if (aiImageOutput) {
          aiImageOutput.innerHTML = `<img src="${editedImageUrl}" alt="AI Edited Image">`;
        }

        clearImageSelection();
        promptInput.value = "";
        setAiStatus(aiImageStatus, "✅ Image edited successfully!");
      };
      newImg.src = editedImageUrl;
    }
  } catch (error) {
    console.error("Image edit error:", error);
    alert("Failed to edit image: " + error.message);
  } finally {
    applyBtn.disabled = false;
    applyBtn.textContent = "✨ Apply Edit";
  }
}

async function callInpaintingAPI(imageDataUrl, maskDataUrl, prompt) {
  const rawApiSettings = loadApiSettings();
  const apiSettings = convertApiSettingsToLegacyFormat(rawApiSettings);
  console.log("🎨 Image edit settings:", {
    provider: apiSettings?.image?.paidApi || apiSettings?.image?.freeApi || "",
    hasKey: !!(
      apiSettings?.image?.paidApiKey || apiSettings?.image?.freeApiKey
    ),
  });

  const provider = apiSettings?.image?.paidApi || "openai-dalle";
  let apiKey = apiSettings?.image?.paidApiKey;

  if (!apiKey) throw new Error("No API key configured for image editing");

  // Decrypt if encrypted
  if (
    typeof ApiKeyEncryption !== "undefined" &&
    ApiKeyEncryption.isEncrypted(apiKey)
  ) {
    apiKey = ApiKeyEncryption.decrypt(apiKey);
  }

  // Convert data URLs to blobs for API calls
  const imageBlob = await dataUrlToBlob(imageDataUrl);
  const maskBlob = await dataUrlToBlob(maskDataUrl);

  // Try DALL-E 3 first (better quality, supports editing via gpt-image-1)
  // Then fall back to DALL-E 2 inpainting API

  if (provider === "openai-dalle" || provider === "openai") {
    // === Try 1: DALL-E 3 / GPT-Image-1 (newer API) ===
    try {
      console.log("🎨 Trying image edit with gpt-image-1 model...");

      const formData = new FormData();
      formData.append("image", imageBlob, "image.png");
      formData.append("mask", maskBlob, "mask.png");
      formData.append("prompt", prompt);
      formData.append("model", "gpt-image-1"); // New model that supports editing
      formData.append("n", "1");
      formData.append("size", "1024x1024");

      const response = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        console.log("✅ gpt-image-1 edit successful");
        // Prefer b64_json to avoid CORS issues, fallback to URL
        const b64 = data.data?.[0]?.b64_json;
        if (b64) {
          return `data:image/png;base64,${b64}`;
        }
        return data.data?.[0]?.url || "";
      }

      const errorData = await response.json().catch(() => ({}));
      console.log("⚠️ gpt-image-1 edit failed, trying DALL-E 2...", errorData);
    } catch (e) {
      console.log("⚠️ gpt-image-1 error, trying DALL-E 2...", e.message);
    }

    // === Try 2: DALL-E 2 inpainting (legacy API) ===
    try {
      console.log("🎨 Trying DALL-E 2 inpainting...");

      const formData = new FormData();
      formData.append("image", imageBlob, "image.png");
      formData.append("mask", maskBlob, "mask.png");
      formData.append("prompt", prompt);
      formData.append("model", "dall-e-2");
      formData.append("n", "1");
      formData.append("size", "1024x1024");

      const response = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        console.log("✅ DALL-E 2 inpainting successful");
        // Prefer b64_json to avoid CORS issues
        const b64 = data.data?.[0]?.b64_json;
        if (b64) {
          return `data:image/png;base64,${b64}`;
        }
        return data.data?.[0]?.url || "";
      }

      const errorData = await response.json().catch(() => ({}));
      console.log("⚠️ DALL-E 2 inpainting failed:", errorData);
    } catch (e) {
      console.log("⚠️ DALL-E 2 error:", e.message);
    }
  }

  // === Fallback: Generate new image with prompt ===
  console.log("🎨 Fallback: Generating new image with enhanced prompt...");
  const enhancedPrompt = `${prompt}. Create a complete, high-quality image based on this description.`;

  try {
    const result = await fetchImageAIExternal({
      provider: provider,
      apiKey: apiKey,
      prompt: enhancedPrompt,
      aspectRatio: "1:1",
    });

    console.log("✅ Fallback image generation result:", result);
    return result;
  } catch (error) {
    console.error("❌ All image edit methods failed:", error);

    if (error.message?.includes("does not have access to model")) {
      throw new Error(
        "Your OpenAI project may not have access to image editing models. Try using the prompt to generate a new image instead.",
      );
    }

    throw error;
  }
}

async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return await response.blob();
}

async function handleAddAiImageToLibrary() {
  if (!currentGeneratedImageUrl) {
    setAiStatus(aiImageStatus, "No image to add.", true);
    return;
  }
  try {
    if (currentAiImageLibraryRef) {
      setAiStatus(aiImageStatus, "This image is already in the Shared Library.");
      return;
    }
    const response = await fetch(currentGeneratedImageUrl);
    if (!response.ok) throw new Error(`Could not read the generated image (${response.status}).`);
    const blob = await response.blob();
    const edit = imageEditorState.currentImageUrl === currentGeneratedImageUrl
      ? imageEditorState.lastEdit
      : null;
    const saved = await widgetsSharedLibrary.saveImage({
      blob,
      label: "AI generated image",
      sourceBlob: edit?.sourceBlob || null,
      maskBlob: edit?.maskBlob || null,
      extension: edit
        ? {
            imageEditor: {
              provider: edit.provider,
              model: edit.model,
              prompt: edit.prompt,
              pixelSelection: edit.selection,
              normalizedSelection: edit.normalizedSelection,
              parent: null,
              createdAt: new Date().toISOString(),
            },
          }
        : {},
    });
    currentAiImageLibraryRef = {
      itemId: saved.item.id,
      itemRevision: saved.item.revision,
      sourceAssetId: saved.sourceAssetId,
      resultAssetId: saved.resultAssetId,
      label: saved.item.label,
    };
    setAiStatus(aiImageStatus, `Added to Shared Library (${saved.reusedAssets ? "asset reused" : "new asset"}).`);
  } catch (error) {
    console.error("Failed to add AI image to Shared Library:", error);
    setAiStatus(aiImageStatus, `Shared Library: ${error.message}`, true);
  }
}

// --- AI Video Lab Functions ---
let currentVideoSourceImage = null;
let currentGeneratedVideoUrl = null;

function switchVideoInputTab(inputType) {
  document.querySelectorAll(".ai-video-tab-btn").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-video-input-type") === inputType,
    );
  });
  document.querySelectorAll(".ai-video-tab-content").forEach((content) => {
    content.classList.remove("active");
  });
  const activeContent = document.getElementById(
    inputType === "text" ? "aiVideoTextTab" : "aiVideoImageTab",
  );
  activeContent?.classList.add("active");
}

function toggleVideoSettings() {
  const isExpanded = aiVideoSettingsContent?.style.display === "block";
  if (aiVideoSettingsContent) {
    aiVideoSettingsContent.style.display = isExpanded ? "none" : "block";
  }
  const arrow = aiVideoSettingsToggle?.querySelector(".settings-arrow");
  if (arrow) {
    arrow.style.transform = isExpanded ? "rotate(0deg)" : "rotate(180deg)";
  }
}

function handleVideoImageSelect(e) {
  const file = e.target.files?.[0];
  if (file && file.type.startsWith("image/")) {
    loadVideoReferenceImage(file);
  }
}

function handleVideoDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  aiVideoDropzone?.classList.add("dragover");
}

function handleVideoDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  aiVideoDropzone?.classList.remove("dragover");
}

function handleVideoDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  aiVideoDropzone?.classList.remove("dragover");

  const file = e.dataTransfer?.files?.[0];
  if (file && file.type.startsWith("image/")) {
    loadVideoReferenceImage(file);
  }
}

function loadVideoReferenceImage(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    currentVideoSourceImage = e.target.result;
    if (aiVideoPreviewImg) aiVideoPreviewImg.src = currentVideoSourceImage;
    if (aiVideoDropzone) aiVideoDropzone.style.display = "none";
    if (aiVideoImagePreview) aiVideoImagePreview.style.display = "block";
  };
  reader.readAsDataURL(file);
}

function clearVideoReferenceImage() {
  currentVideoSourceImage = null;
  if (aiVideoPreviewImg) aiVideoPreviewImg.src = "";
  if (aiVideoDropzone) aiVideoDropzone.style.display = "block";
  if (aiVideoImagePreview) aiVideoImagePreview.style.display = "none";
  if (aiVideoImageInput) aiVideoImageInput.value = "";
}

async function handleGenerateVideo() {
  const prompt = aiVideoPrompt?.value.trim();
  if (!prompt) {
    setAiStatus(aiVideoStatus, "Please enter a video description.", true);
    return;
  }
  await generateVideoWithSettings(prompt, null);
}

async function handleGenerateVideoFromImage() {
  const prompt =
    aiVideoMotionPrompt?.value.trim() ||
    "Animate this image with natural motion";
  if (!currentVideoSourceImage) {
    setAiStatus(aiVideoStatus, "Please add a source image first.", true);
    return;
  }
  await generateVideoWithSettings(prompt, currentVideoSourceImage);
}

async function generateVideoWithSettings(prompt, sourceImage) {
  // Get settings from API Settings
  const settings = JSON.parse(
    localStorage.getItem("smdeltartApiSettings") || "{}",
  );

  // Pipeline tracking (same pattern as Text/Image AI)
  const pipeline = {
    attempts: [],
    log(provider, status, error = null) {
      const entry = { provider, status, error, time: new Date().toISOString() };
      this.attempts.push(entry);
      const icon =
        status === "success"
          ? "✅"
          : status === "skip"
            ? "⏭️"
            : status === "attempting"
              ? "🔄"
              : "❌";
      console.log(
        `${icon} Video Pipeline [${this.attempts.length}]: ${provider} → ${status}${error ? ` (${error})` : ""}`,
      );
    },
    summary() {
      console.log("🎬 ═══════════════════════════════════════");
      console.log("🎬 VIDEO GENERATION PIPELINE SUMMARY");
      console.log("🎬 ═══════════════════════════════════════");
      this.attempts.forEach((a, i) => {
        const icon =
          a.status === "success" ? "✅" : a.status === "skip" ? "⏭️" : "❌";
        console.log(
          `🎬 ${i + 1}. ${icon} ${a.provider}: ${a.status}${a.error ? ` - ${a.error}` : ""}`,
        );
      });
      console.log("🎬 ═══════════════════════════════════════");
    },
  };

  // Determine video provider
  let provider = aiVideoProvider?.value || "auto";
  let apiKey = null;

  if (provider === "auto") {
    pipeline.log("auto-detect", "attempting");
    // Check API settings for configured video provider
    if (settings.paidVideoApiRadio && settings.paidVideoApi) {
      provider = settings.paidVideoApi;
      apiKey = settings.paidVideoApiKey;
      pipeline.log(provider + " (paid)", "selected");
    } else if (settings.freeVideoApiRadio && settings.freeVideoApi) {
      provider = settings.freeVideoApi;
      apiKey = settings.freeVideoApiKey;
      pipeline.log(provider + " (free)", "selected");
    } else {
      // Fallback chain: try to find ANY available video key
      // PRIORITY: HuggingFace first (has CORS support for browsers!)
      // 1. Check for HuggingFace key first (browser-friendly!)
      if (
        settings.freeImageApiKey &&
        (settings.freeImageApi === "huggingface-image" ||
          settings.freeImageApi === "huggingface")
      ) {
        provider = "huggingface-video";
        apiKey = settings.freeImageApiKey;
        pipeline.log("huggingface-video (image key)", "selected");
      }
      // 2. Check for Replicate key (may have CORS issues in browser)
      else if (
        settings.freeImageApiKey &&
        settings.freeImageApi === "replicate"
      ) {
        provider = "replicate-video";
        apiKey = settings.freeImageApiKey;
        pipeline.log("replicate-video (image key)", "selected");
      }
      // 3. Check for any HuggingFace key we can find
      else if (
        settings.freeTextApiKey &&
        settings.freeTextApi === "huggingface"
      ) {
        provider = "huggingface-video";
        apiKey = settings.freeTextApiKey;
        pipeline.log("huggingface-video (text key)", "selected");
      }
      // 4. Check paid video key
      else if (settings.paidVideoApiKey) {
        provider = settings.paidVideoApi || "huggingface-video";
        apiKey = settings.paidVideoApiKey;
        pipeline.log(provider + " (paid fallback)", "selected");
      }
      // 5. NO API KEY? Use FREE HuggingFace Spaces - no key required!
      else {
        provider = "hf-spaces";
        apiKey = null;
        pipeline.log("hf-spaces (no key)", "selected");
      }
    }
  } else {
    // Manual provider selection - get corresponding key from settings
    if (provider === "replicate-video") {
      // Try multiple sources for Replicate key
      apiKey =
        settings.freeVideoApiKey ||
        settings.paidVideoApiKey ||
        settings.freeImageApiKey;
    } else if (provider === "huggingface-video") {
      // Try all possible HuggingFace key locations
      apiKey =
        settings.freeVideoApiKey ||
        settings.freeImageApiKey ||
        settings.freeTextApiKey;
    } else if (provider === "openai-sora") {
      apiKey = settings.paidTextApiKey || settings.paidVideoApiKey;
    } else {
      apiKey = settings.paidVideoApiKey || settings.freeVideoApiKey;
    }
  }

  // Decrypt API key if encrypted
  if (apiKey && apiKey.startsWith("ENC:")) {
    apiKey = ApiKeyEncryption.decrypt(apiKey);
  }

  // HF Spaces doesn't need a key!
  if (!apiKey && provider !== "hf-spaces" && provider !== "no-key-demo") {
    setAiStatus(
      aiVideoStatus,
      `⚠️ No API key for ${provider}. 
Try "🌐 HF Spaces (No Key)" - it's FREE and works in browser!`,
      true,
    );
    return;
  }

  // Get generation settings
  const duration = parseInt(aiVideoDuration?.value || "10");
  const aspectRatio = aiVideoAspectRatio?.value || "16:9";
  const motionIntensity = aiVideoMotionIntensity?.value || "normal";

  // Show loading state
  const providerName =
    {
      "replicate-video": "Replicate",
      "huggingface-video": "HuggingFace",
      "fal-video": "FAL.ai",
      "luma-dream": "Luma",
      "runway-gen3": "Runway",
      "kling-ai": "Kling",
      "openai-sora": "Sora",
    }[provider] || provider;

  setAiStatus(
    aiVideoStatus,
    `🎬 Generating with ${providerName}... (1-3 min)`,
    false,
  );
  if (generatedVideo) generatedVideo.style.display = "none";
  if (downloadVideoBtn) downloadVideoBtn.classList.add("hidden");
  if (addAiVideoToLibraryBtn) addAiVideoToLibraryBtn.classList.add("hidden");

  console.log(`🎬 Video generation request:`, {
    provider,
    prompt,
    duration,
    aspectRatio,
    motionIntensity,
    hasSourceImage: !!sourceImage,
  });

  try {
    pipeline.log(provider, "attempting");
    const videoUrl = await fetchVideoAIExternal({
      provider,
      apiKey,
      prompt,
      duration,
      aspectRatio,
      motionIntensity,
      sourceImage,
    });

    if (videoUrl) {
      pipeline.log(provider, "success");
      pipeline.summary();
      currentGeneratedVideoUrl = videoUrl;
      if (generatedVideo) {
        generatedVideo.src = videoUrl;
        generatedVideo.style.display = "block";
        generatedVideo.load();
      }
      if (downloadVideoBtn) downloadVideoBtn.classList.remove("hidden");
      if (addAiVideoToLibraryBtn)
        addAiVideoToLibraryBtn.classList.remove("hidden");
      setAiStatus(aiVideoStatus, "✅ Video generated successfully!");
    } else {
      throw new Error("No video URL returned");
    }
  } catch (error) {
    pipeline.log(provider, "failed", error.message);
    pipeline.summary();
    console.error("Video generation failed:", error);

    // Check if it's the CORS/browser limitation error
    if (
      error.message.includes("CORS") ||
      error.message.includes("browser") ||
      error.message.includes("WORKING ALTERNATIVES")
    ) {
      // Show enhanced error with links in output container
      if (aiVideoOutputContainer) {
        aiVideoOutputContainer.innerHTML = `
                    <div style="padding: 20px; text-align: center; background: var(--glass-bg); border-radius: 12px; border: 1px solid var(--border-color);">
                        <div style="font-size: 48px; margin-bottom: 15px;">🚫</div>
                        <h3 style="color: var(--text-color); margin-bottom: 15px;">Browser Video Generation Limited</h3>
                        <p style="color: var(--text-muted); margin-bottom: 20px; font-size: 14px;">
                            Video APIs block browser requests (CORS). Use these alternatives:
                        </p>
                        <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: center;">
                            <a href="https://sora.com" target="_blank" rel="noopener" 
                               style="display: inline-flex; align-items: center; gap: 8px; padding: 12px 20px; background: linear-gradient(135deg, #10a37f, #1a7f64); color: white; border-radius: 8px; text-decoration: none; font-weight: 600;">
                                🎬 Sora (OpenAI)
                            </a>
                            <a href="https://runwayml.com" target="_blank" rel="noopener"
                               style="display: inline-flex; align-items: center; gap: 8px; padding: 12px 20px; background: linear-gradient(135deg, #6366f1, #4f46e5); color: white; border-radius: 8px; text-decoration: none; font-weight: 600;">
                                🎥 Runway Gen-3
                            </a>
                            <a href="https://pika.art" target="_blank" rel="noopener"
                               style="display: inline-flex; align-items: center; gap: 8px; padding: 12px 20px; background: linear-gradient(135deg, #ec4899, #db2777); color: white; border-radius: 8px; text-decoration: none; font-weight: 600;">
                                🌸 Pika Labs
                            </a>
                            <a href="https://klingai.com" target="_blank" rel="noopener"
                               style="display: inline-flex; align-items: center; gap: 8px; padding: 12px 20px; background: linear-gradient(135deg, #f59e0b, #d97706); color: white; border-radius: 8px; text-decoration: none; font-weight: 600;">
                                🔥 Kling AI
                            </a>
                        </div>
                        <p style="color: var(--text-muted); margin-top: 20px; font-size: 12px;">
                            💡 Deploy this app to Vercel for full API access!
                        </p>
                    </div>
                `;
      }
      setAiStatus(
        aiVideoStatus,
        "⚠️ Use web apps above for video generation",
        true,
      );
    } else {
      setAiStatus(aiVideoStatus, `❌ Error: ${error.message}`, true);
    }
  }
}
function handleDownloadVideo() {
  if (!currentGeneratedVideoUrl) {
    setAiStatus(aiVideoStatus, "No video to download.", true);
    return;
  }

  const link = document.createElement("a");
  link.href = currentGeneratedVideoUrl;
  link.download = `ai-video-${Date.now()}.mp4`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setAiStatus(aiVideoStatus, "📥 Video downloaded!");
}

function handleAddVideoToLibrary() {
  if (!currentGeneratedVideoUrl) {
    setAiStatus(aiVideoStatus, "No video to add.", true);
    return;
  }
  const saved = addClip({
    type: "video",
    content: currentGeneratedVideoUrl,
    name: "AI generated video",
  });
  setAiStatus(
    aiVideoStatus,
    saved ? "Video added to Clips!" : "Failed to add video.",
    !saved,
  );
}

// --- TTS Functions ---
function getElevenLabsTtsModelId() {
  const allowed = new Set(["eleven_v3", "eleven_multilingual_v2"]);
  const toolModel =
    window.SmartClipboardTtsTools?.getElevenlabsModel?.() || "";
  if (allowed.has(toolModel)) return toolModel;
  const settings = loadApiSettings();
  const globalModel =
    settings?.elevenlabsTtsModelId ||
    settings?.normalized?.tts?.model ||
    settings?.elevenlabsModel ||
    "";
  return allowed.has(globalModel) ? globalModel : "eleven_v3";
}

async function handleGenerateSpeech() {
  const text = ttsInput?.value.trim();
  if (!text) {
    setAiStatus(ttsStatus, "Please enter text to convert.", true);
    return;
  }

  // Pipeline tracking (same pattern as other AI functions)
  const pipeline = {
    attempts: [],
    log(provider, status, error = null) {
      const entry = { provider, status, error, time: new Date().toISOString() };
      this.attempts.push(entry);
      const icon =
        status === "success"
          ? "✅"
          : status === "skip"
            ? "⏭️"
            : status === "attempting"
              ? "🔄"
              : "❌";
      console.log(
        `${icon} TTS Pipeline [${this.attempts.length}]: ${provider} → ${status}${error ? ` (${error})` : ""}`,
      );
    },
    summary() {
      console.log("🔊 ═══════════════════════════════════════");
      console.log("🔊 TEXT-TO-SPEECH PIPELINE SUMMARY");
      console.log("🔊 ═══════════════════════════════════════");
      this.attempts.forEach((a, i) => {
        const icon =
          a.status === "success" ? "✅" : a.status === "skip" ? "⏭️" : "❌";
        console.log(
          `🔊 ${i + 1}. ${icon} ${a.provider}: ${a.status}${a.error ? ` - ${a.error}` : ""}`,
        );
      });
      console.log("🔊 ═══════════════════════════════════════");
    },
  };

  setAiStatus(ttsStatus, "Generating speech...");

  // Get current TTS provider from settings
  const settings = loadApiSettings();
  const providerMode = getProviderMode(settings);
  const isProxyMode = providerMode === "proxy";
  const ttsProvider = settings?.externalTtsApi || "browser";
  const selectedVoice = ttsVoice?.value;
  const elevenLabsModelId = getElevenLabsTtsModelId();

  // All TTS providers are now implemented!
  // Providers: browser, openai-tts, edge-tts, elevenlabs, google-tts, azure-tts, amazon-polly, playht, coqui-tts, espeak

  // ═══════════════════════════════════════════════════
  // OpenAI TTS API
  // ═══════════════════════════════════════════════════
  if (
    ttsProvider === "openai-tts" &&
    (settings?.externalTtsApiKey || isProxyMode)
  ) {
    pipeline.log("OpenAI TTS", "attempting");
    try {
      const model = settings?.openaiTtsModel || "tts-1";
      const voice = selectedVoice || "alloy";
      const proxyBase = String(settings?.proxyBaseUrl || "").trim();
      const proxyToken = String(settings?.smrtProxyToken || "").trim();

      const response = isProxyMode
        ? await fetch(
            proxyBase
              ? `${proxyBase.replace(/\/$/, "")}/api/openai-tts`
              : "/api/openai-tts",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(proxyToken ? { "x-smrt-token": proxyToken } : {}),
              },
              body: JSON.stringify({
                model,
                voice,
                input: text,
                format: "mp3",
              }),
            },
          )
        : await fetch("https://api.openai.com/v1/audio/speech", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${decryptApiKey(settings.externalTtsApiKey)}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model,
              voice,
              input: text,
            }),
          });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `HTTP ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("OpenAI TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (OpenAI ${voice})`);
        URL.revokeObjectURL(audioUrl);
      };

      audio.onerror = () => {
        pipeline.log("OpenAI TTS", "failed", "Audio playback error");
        setAiStatus(ttsStatus, "Audio playback failed", true);
      };

      setAiStatus(ttsStatus, `Speaking with OpenAI ${voice}...`);
      audio.play();
      console.log(
        `%c🔊 OpenAI TTS: model=${model}, voice=${voice}`,
        "color: #22c55e;",
      );
      return;
    } catch (error) {
      pipeline.log("OpenAI TTS", "failed", error.message);
      console.error("OpenAI TTS Error:", error);
      setAiStatus(ttsStatus, `OpenAI TTS failed: ${error.message}`, true);
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Edge TTS (via edge-tts-api proxy or direct)
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "edge-tts") {
    pipeline.log("Edge TTS", "attempting");
    try {
      // Edge TTS uses neural voices - no API key needed
      const voice = selectedVoice || "en-US-AriaNeural";

      console.log(`%c🔊 Edge TTS: voice=${voice}`, "color: #22c55e;");

      // Note: StreamElements API now requires authentication (401 error)
      // Fall back to browser TTS which has similar Microsoft voices on Windows
      console.warn(
        "⚠️ Edge TTS (StreamElements) requires authentication - using browser voices",
      );
      pipeline.log(
        "Edge TTS",
        "unavailable",
        "API requires auth - using browser TTS with Microsoft voices",
      );

      // On Windows, browser speechSynthesis includes Microsoft neural voices
      // Try to find a matching Microsoft voice
      const voices = speechSynthesis.getVoices();
      const msVoices = voices.filter(
        (v) => v.name.includes("Microsoft") && v.name.includes("Neural"),
      );

      if (msVoices.length > 0) {
        // Use Microsoft neural voice if available (Windows 10/11)
        const preferredVoice =
          msVoices.find((v) => v.lang.startsWith("en")) || msVoices[0];
        console.log(
          `%c🔊 Using browser Microsoft voice: ${preferredVoice.name}`,
          "color: #22c55e;",
        );

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = preferredVoice;
        utterance.rate = 1.0;
        utterance.pitch = 1.0;

        utterance.onstart = () => {
          setAiStatus(ttsStatus, `Speaking with ${preferredVoice.name}...`);
        };

        utterance.onend = () => {
          pipeline.log("Edge TTS (browser)", "success");
          pipeline.summary();
          setAiStatus(ttsStatus, `Speech completed! (${preferredVoice.name})`);
        };

        utterance.onerror = (e) => {
          pipeline.log("Edge TTS (browser)", "failed", e.error);
          setAiStatus(ttsStatus, "Speech synthesis error", true);
        };

        speechSynthesis.speak(utterance);
        return;
      } else {
        // No Microsoft voices, use standard browser fallback
        pipeline.log(
          "Edge TTS",
          "unavailable",
          "No Microsoft voices - using standard browser TTS",
        );
        useBrowserSpeechSynthesis(text, pipeline, ttsStatus, null);
        return;
      }
    } catch (error) {
      pipeline.log("Edge TTS", "failed", error.message);
      console.error("Edge TTS Error:", error);
      useBrowserSpeechSynthesis(text, pipeline, ttsStatus, null);
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // ElevenLabs TTS API
  // https://elevenlabs.io/docs/api-reference/text-to-speech
  // ═══════════════════════════════════════════════════
  if (
    ttsProvider === "elevenlabs" &&
    (settings?.externalTtsApiKey || isProxyMode)
  ) {
    pipeline.log("ElevenLabs TTS", "attempting");
    try {
      const localVoiceId = _clipboardElevenLabsVoiceIds.get(selectedVoice) || "";
      if (!isProxyMode && !localVoiceId) {
        throw new Error("Select an ElevenLabs voice in Local BYOK mode");
      }

      const proxyBase = String(settings?.proxyBaseUrl || "").trim();
      const proxyToken = String(settings?.smrtProxyToken || "").trim();

      const response = isProxyMode
        ? await fetch(
            proxyBase
              ? `${proxyBase.replace(/\/$/, "")}/api/elevenlabs-tts`
              : "/api/elevenlabs-tts",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "audio/mpeg",
                ...(proxyToken ? { "x-smrt-token": proxyToken } : {}),
              },
              body: JSON.stringify({
                text,
                voiceAlias: "server-default",
                model_id: elevenLabsModelId,
                voiceSettings: {
                  stability: 0.5,
                  similarity_boost: 0.75,
                  style: 0,
                  use_speaker_boost: true,
                },
              }),
            },
          )
        : await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(localVoiceId)}`,
            {
              method: "POST",
              headers: {
                "xi-api-key": decryptApiKey(settings.externalTtsApiKey),
                "Content-Type": "application/json",
                Accept: "audio/mpeg",
              },
              body: JSON.stringify({
                text,
                model_id: elevenLabsModelId,
                voice_settings: {
                  stability: 0.5,
                  similarity_boost: 0.75,
                  style: 0,
                  use_speaker_boost: true,
                },
              }),
            },
          );

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorData}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("ElevenLabs TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (ElevenLabs)`);
        URL.revokeObjectURL(audioUrl);
      };

      audio.onerror = () => {
        pipeline.log("ElevenLabs TTS", "failed", "Audio playback error");
        setAiStatus(ttsStatus, "Audio playback failed", true);
      };

      setAiStatus(ttsStatus, `Speaking with ElevenLabs...`);
      audio.play();
      return;
    } catch (error) {
      pipeline.log("ElevenLabs TTS", "failed", error.message);
      console.error("ElevenLabs TTS Error:", error);
      setAiStatus(ttsStatus, `ElevenLabs failed: ${error.message}`, true);
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Google Cloud TTS API
  // https://cloud.google.com/text-to-speech/docs/reference/rest/v1/text/synthesize
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "google-tts" && settings?.externalTtsApiKey) {
    pipeline.log("Google Cloud TTS", "attempting");
    try {
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const voice = selectedVoice || "en-US-Standard-A";
      const languageCode = voice.split("-").slice(0, 2).join("-") || "en-US";

      const response = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            input: { text: text },
            voice: {
              languageCode: languageCode,
              name: voice,
            },
            audioConfig: { audioEncoding: "MP3" },
          }),
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const audioContent = data.audioContent;
      const audioUrl = `data:audio/mp3;base64,${audioContent}`;
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("Google Cloud TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (Google TTS)`);
      };

      audio.onerror = () => {
        pipeline.log("Google Cloud TTS", "failed", "Audio playback error");
        setAiStatus(ttsStatus, "Audio playback failed", true);
      };

      setAiStatus(ttsStatus, `Speaking with Google TTS ${voice}...`);
      audio.play();
      console.log(`%c🔊 Google TTS: voice=${voice}`, "color: #22c55e;");
      return;
    } catch (error) {
      pipeline.log("Google Cloud TTS", "failed", error.message);
      console.error("Google TTS Error:", error);
      setAiStatus(ttsStatus, `Google TTS failed: ${error.message}`, true);
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Azure Cognitive Services TTS
  // https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "azure-tts" && settings?.externalTtsApiKey) {
    pipeline.log("Azure TTS", "attempting");
    try {
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const voice = selectedVoice || "en-US-JennyNeural";
      // Azure requires region in endpoint - default to eastus
      const region = settings?.azureTtsRegion || "eastus";

      const ssml = `<speak version='1.0' xml:lang='en-US'>
                <voice name='${voice}'>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</voice>
            </speak>`;

      const response = await fetch(
        `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
        {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": apiKey,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
          },
          body: ssml,
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("Azure TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (Azure TTS)`);
        URL.revokeObjectURL(audioUrl);
      };

      audio.onerror = () => {
        pipeline.log("Azure TTS", "failed", "Audio playback error");
        setAiStatus(ttsStatus, "Audio playback failed", true);
      };

      setAiStatus(ttsStatus, `Speaking with Azure TTS ${voice}...`);
      audio.play();
      console.log(
        `%c🔊 Azure TTS: voice=${voice}, region=${region}`,
        "color: #22c55e;",
      );
      return;
    } catch (error) {
      pipeline.log("Azure TTS", "failed", error.message);
      console.error("Azure TTS Error:", error);
      setAiStatus(ttsStatus, `Azure TTS failed: ${error.message}`, true);
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Amazon Polly TTS (via AWS SDK or direct REST)
  // https://docs.aws.amazon.com/polly/latest/dg/API_SynthesizeSpeech.html
  // Note: Requires AWS credentials (Access Key + Secret)
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "amazon-polly" && settings?.externalTtsApiKey) {
    pipeline.log("Amazon Polly", "attempting");
    try {
      // Amazon Polly requires AWS Signature V4 authentication
      // For browser use, typically use a backend proxy or AWS SDK
      // Here we'll try a simplified approach assuming user has set up a proxy
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const voice = selectedVoice || "Joanna";

      // Check if user configured a proxy endpoint
      const proxyUrl = settings?.amazonPollyProxy || null;

      if (!proxyUrl) {
        throw new Error(
          "Amazon Polly requires a backend proxy. Set amazonPollyProxy in settings or use AWS Amplify.",
        );
      }

      const response = await fetch(proxyUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          Text: text,
          VoiceId: voice,
          OutputFormat: "mp3",
          Engine: "neural",
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("Amazon Polly", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (Amazon Polly)`);
        URL.revokeObjectURL(audioUrl);
      };

      setAiStatus(ttsStatus, `Speaking with Amazon Polly ${voice}...`);
      audio.play();
      return;
    } catch (error) {
      pipeline.log("Amazon Polly", "failed", error.message);
      console.error("Amazon Polly Error:", error);
      setAiStatus(ttsStatus, `Amazon Polly failed: ${error.message}`, true);
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Play.ht TTS API
  // https://docs.play.ht/reference/api-generate-audio
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "playht" && settings?.externalTtsApiKey) {
    pipeline.log("Play.ht TTS", "attempting");
    try {
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const userId = settings?.playhtUserId || "";
      const voice =
        selectedVoice ||
        "s3://voice-cloning-zero-shot/775ae416-49bb-4fb6-bd45-740f205d20a1/jennifersaad/manifest.json";

      if (!userId) {
        throw new Error(
          "Play.ht requires User ID. Set playhtUserId in settings.",
        );
      }

      // Play.ht v2 API - create conversion job
      const response = await fetch("https://api.play.ht/api/v2/tts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "X-User-Id": userId,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: text,
          voice: voice,
          output_format: "mp3",
          speed: 1.0,
        }),
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorData}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("Play.ht TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (Play.ht)`);
        URL.revokeObjectURL(audioUrl);
      };

      setAiStatus(ttsStatus, `Speaking with Play.ht...`);
      audio.play();
      console.log(`%c🔊 Play.ht TTS: voice=${voice}`, "color: #22c55e;");
      return;
    } catch (error) {
      pipeline.log("Play.ht TTS", "failed", error.message);
      console.error("Play.ht Error:", error);
      setAiStatus(ttsStatus, `Play.ht failed: ${error.message}`, true);
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Coqui TTS (Local or hosted)
  // https://github.com/coqui-ai/TTS - Requires local server
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "coqui-tts") {
    pipeline.log("Coqui TTS", "attempting");
    try {
      // Coqui TTS typically runs as local server on port 5002
      const coquiUrl = settings?.coquiTtsUrl || "http://localhost:5002/api/tts";
      const voice = selectedVoice || "tts_models/en/ljspeech/tacotron2-DDC";

      const response = await fetch(
        `${coquiUrl}?text=${encodeURIComponent(text)}&speaker_id=&style_wav=&language_id=`,
        {
          method: "GET",
        },
      );

      if (!response.ok) {
        throw new Error(`Coqui server error: ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("Coqui TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (Coqui TTS)`);
        URL.revokeObjectURL(audioUrl);
      };

      audio.onerror = () => {
        pipeline.log("Coqui TTS", "failed", "Audio playback error");
        setAiStatus(ttsStatus, "Audio playback failed", true);
      };

      setAiStatus(ttsStatus, `Speaking with Coqui TTS...`);
      audio.play();
      console.log(`%c🔊 Coqui TTS: model=${voice}`, "color: #22c55e;");
      return;
    } catch (error) {
      pipeline.log("Coqui TTS", "failed", error.message);
      console.error("Coqui TTS Error:", error);
      setAiStatus(
        ttsStatus,
        `Coqui TTS failed: ${error.message}. Is the local server running?`,
        true,
      );
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // eSpeak TTS (via espeak-ng server or WASM)
  // https://github.com/nickarls/espeak-ng-wasm
  // ═══════════════════════════════════════════════════
  if (ttsProvider === "espeak") {
    pipeline.log("eSpeak TTS", "attempting");
    try {
      // eSpeak typically requires a local server or WASM module
      const espeakUrl = settings?.espeakTtsUrl || "http://localhost:5003/speak";
      const voice = selectedVoice || "en";

      const response = await fetch(espeakUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text,
          voice: voice,
          speed: 175,
          pitch: 50,
        }),
      });

      if (!response.ok) {
        throw new Error(`eSpeak server error: ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        pipeline.log("eSpeak TTS", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech completed! (eSpeak)`);
        URL.revokeObjectURL(audioUrl);
      };

      setAiStatus(ttsStatus, `Speaking with eSpeak ${voice}...`);
      audio.play();
      console.log(`%c🔊 eSpeak TTS: voice=${voice}`, "color: #22c55e;");
      return;
    } catch (error) {
      pipeline.log("eSpeak TTS", "failed", error.message);
      console.error("eSpeak Error:", error);
      setAiStatus(
        ttsStatus,
        `eSpeak failed: ${error.message}. Is the local server running?`,
        true,
      );
      pipeline.summary();
      return;
    }
  }

  // ═══════════════════════════════════════════════════
  // Browser Speech Synthesis (fallback for all other cases)
  // ═══════════════════════════════════════════════════
  useBrowserSpeechSynthesis(text, pipeline, ttsStatus, selectedVoice);
}

// Extracted browser speech synthesis to reusable function
async function useBrowserSpeechSynthesis(
  text,
  pipeline,
  ttsStatus,
  selectedVoice,
) {
  try {
    pipeline.log("browser speechSynthesis", "attempting");
    if ("speechSynthesis" in window) {
      // Stop any current speech
      speechSynthesis.cancel();

      // Wait for voices to load if they haven't already
      let voices = speechSynthesis.getVoices();
      if (voices.length === 0) {
        await new Promise((resolve) => {
          speechSynthesis.addEventListener("voiceschanged", resolve, {
            once: true,
          });
          setTimeout(resolve, 1000);
        });
        voices = speechSynthesis.getVoices();
      }

      const utterance = new SpeechSynthesisUtterance(text);

      // Use exact voice name from dropdown (only if it's a browser voice)
      let selectedVoiceObj = null;
      if (selectedVoice) {
        selectedVoiceObj = voices.find((v) => v.name === selectedVoice);
      }

      // If no match (e.g., dropdown had non-browser voices), pick a good default
      if (!selectedVoiceObj) {
        // Prefer high-quality English voices
        selectedVoiceObj =
          voices.find(
            (v) => v.name.includes("Microsoft") && v.lang.startsWith("en"),
          ) ||
          voices.find(
            (v) => v.name.includes("Google") && v.lang.startsWith("en"),
          ) ||
          voices.find((v) => v.lang.startsWith("en")) ||
          voices[0];
        if (selectedVoiceObj) {
          console.log(
            `%c🔊 Auto-selected browser voice: ${selectedVoiceObj.name}`,
            "color: #f59e0b;",
          );
        }
      }

      if (selectedVoiceObj) {
        utterance.voice = selectedVoiceObj;
        pipeline.log(`voice: ${selectedVoiceObj.name}`, "selected");
      }

      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      utterance.onstart = () => {
        setAiStatus(
          ttsStatus,
          `Speaking with ${utterance.voice?.name || "default"}...`,
        );
      };

      utterance.onend = () => {
        pipeline.log("browser speechSynthesis", "success");
        pipeline.summary();
        setAiStatus(ttsStatus, "Speech completed!");
      };

      utterance.onerror = (event) => {
        pipeline.log("browser speechSynthesis", "failed", event.error);
        pipeline.summary();
        setAiStatus(ttsStatus, `Speech error: ${event.error}`, true);
      };

      speechSynthesis.speak(utterance);
    } else {
      pipeline.log("browser speechSynthesis", "skip", "not supported");
      throw new Error("Speech synthesis not supported");
    }
  } catch (error) {
    pipeline.summary();
    console.error("TTS Error:", error);
    setAiStatus(ttsStatus, "Error generating speech.", true);
  }
}

async function handleTestTts() {
  setAiStatus(ttsStatus, "Testing TTS capabilities...");

  // Get current TTS provider from settings
  const settings = loadApiSettings();
  const ttsProvider = settings?.externalTtsApi || "browser";
  const testText = "Hello, this is a test of the text-to-speech functionality.";

  // Secure Proxy mode — test ElevenLabs / OpenAI TTS through the server proxy
  // (no local key). Plays the returned audio directly.
  if (
    getProviderMode(settings) === "proxy" &&
    (ttsProvider === "elevenlabs" || ttsProvider === "openai-tts")
  ) {
    try {
      setAiStatus(ttsStatus, `Testing ${ttsProvider} via secure proxy…`);
      const proxyBase = String(settings?.proxyBaseUrl || "").trim();
      const proxyToken = String(settings?.smrtProxyToken || "").trim();
      const headers = { "Content-Type": "application/json" };
      if (proxyToken) headers["x-smrt-token"] = proxyToken;

      const path =
        ttsProvider === "elevenlabs"
          ? "/api/elevenlabs-tts"
          : "/api/openai-tts";
      const endpoint = proxyBase
        ? `${proxyBase.replace(/\/$/, "")}${path}`
        : path;

      const selectedVoice = ttsVoice?.value || "";
      const body =
        ttsProvider === "elevenlabs"
          ? {
              text: testText,
              voiceAlias: "server-default",
              model_id: getElevenLabsTtsModelId(),
            }
          : {
              input: testText,
              model: settings?.openaiTtsModel || "gpt-4o-mini-tts",
              voice: selectedVoice || "alloy",
              format: "mp3",
            };

      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const err = await response.text().catch(() => "");
        throw new Error(`HTTP ${response.status} ${err}`);
      }
      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audio.onended = () => {
        setAiStatus(ttsStatus, `✅ ${ttsProvider} proxy test OK`);
        URL.revokeObjectURL(audioUrl);
      };
      audio.onerror = () =>
        setAiStatus(ttsStatus, "Audio playback failed", true);
      audio.play();
      return;
    } catch (error) {
      setAiStatus(
        ttsStatus,
        `${ttsProvider} proxy test failed: ${error.message}`,
        true,
      );
      return;
    }
  }

  // Check if using OpenAI TTS
  if (ttsProvider === "openai-tts" && settings?.externalTtsApiKey) {
    const apiKey = decryptApiKey(settings.externalTtsApiKey);
    await testOpenAITTS(apiKey);
    return;
  }

  // Check if using Edge TTS
  if (ttsProvider === "edge-tts") {
    const voice =
      document.getElementById("ttsVoice")?.value || "en-US-AriaNeural";
    try {
      setAiStatus(ttsStatus, `Testing Edge TTS with voice: ${voice}...`);

      // Note: StreamElements API now requires auth - use browser Microsoft voices instead
      console.warn(
        "⚠️ Edge TTS (StreamElements) requires authentication - testing with browser Microsoft voices",
      );

      const voices = speechSynthesis.getVoices();
      const msVoices = voices.filter((v) => v.name.includes("Microsoft"));

      if (msVoices.length > 0) {
        const testVoice =
          msVoices.find((v) => v.lang.startsWith("en")) || msVoices[0];
        const utterance = new SpeechSynthesisUtterance(testText);
        utterance.voice = testVoice;
        utterance.onend = () =>
          setAiStatus(
            ttsStatus,
            `✅ Edge TTS (browser fallback): ${testVoice.name}`,
          );
        utterance.onerror = (e) =>
          setAiStatus(ttsStatus, `Edge TTS test failed: ${e.error}`, true);
        speechSynthesis.speak(utterance);
      } else {
        setAiStatus(
          ttsStatus,
          '⚠️ Edge TTS API unavailable - no Microsoft voices found. Try "Browser TTS" instead.',
          true,
        );
      }
      return;
    } catch (error) {
      setAiStatus(ttsStatus, `Edge TTS test failed: ${error.message}`, true);
      return;
    }
  }

  // Check if using ElevenLabs TTS
  if (ttsProvider === "elevenlabs" && settings?.externalTtsApiKey) {
    try {
      setAiStatus(ttsStatus, "Testing ElevenLabs TTS...");
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const voiceId = _clipboardElevenLabsVoiceIds.get(ttsVoice?.value || "");
      if (!voiceId) throw new Error("Select an ElevenLabs voice in Local BYOK mode");
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text: testText,
            model_id: getElevenLabsTtsModelId(),
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.75,
              style: 0,
              use_speaker_boost: true,
            },
          }),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () =>
        setAiStatus(ttsStatus, "ElevenLabs TTS test completed!");
      audio.play();
      return;
    } catch (error) {
      setAiStatus(ttsStatus, `ElevenLabs test failed: ${error.message}`, true);
      return;
    }
  }

  // Check if using Google Cloud TTS
  if (ttsProvider === "google-tts" && settings?.externalTtsApiKey) {
    try {
      setAiStatus(ttsStatus, "Testing Google Cloud TTS...");
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const response = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            input: { text: testText },
            voice: { languageCode: "en-US", name: "en-US-Standard-A" },
            audioConfig: { audioEncoding: "MP3" },
          }),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const audio = new Audio(`data:audio/mp3;base64,${data.audioContent}`);
      audio.onended = () =>
        setAiStatus(ttsStatus, "Google Cloud TTS test completed!");
      audio.play();
      return;
    } catch (error) {
      setAiStatus(ttsStatus, `Google TTS test failed: ${error.message}`, true);
      return;
    }
  }

  // Check if using Azure TTS
  if (ttsProvider === "azure-tts" && settings?.externalTtsApiKey) {
    try {
      setAiStatus(ttsStatus, "Testing Azure TTS...");
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const region = settings?.azureTtsRegion || "eastus";
      const ssml = `<speak version='1.0' xml:lang='en-US'><voice name='en-US-JennyNeural'>${testText}</voice></speak>`;
      const response = await fetch(
        `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
        {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": apiKey,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
          },
          body: ssml,
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () => setAiStatus(ttsStatus, "Azure TTS test completed!");
      audio.play();
      return;
    } catch (error) {
      setAiStatus(ttsStatus, `Azure TTS test failed: ${error.message}`, true);
      return;
    }
  }

  // Check if using Play.ht TTS
  if (
    ttsProvider === "playht" &&
    settings?.externalTtsApiKey &&
    settings?.playhtUserId
  ) {
    try {
      setAiStatus(ttsStatus, "Testing Play.ht TTS...");
      const apiKey = decryptApiKey(settings.externalTtsApiKey);
      const response = await fetch("https://api.play.ht/api/v2/tts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "X-User-Id": settings.playhtUserId,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({ text: testText, output_format: "mp3" }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () =>
        setAiStatus(ttsStatus, "Play.ht TTS test completed!");
      audio.play();
      return;
    } catch (error) {
      setAiStatus(ttsStatus, `Play.ht test failed: ${error.message}`, true);
      return;
    }
  }

  // Check if using Coqui TTS (local)
  if (ttsProvider === "coqui-tts") {
    try {
      setAiStatus(ttsStatus, "Testing Coqui TTS (local)...");
      const coquiUrl = settings?.coquiTtsUrl || "http://localhost:5002/api/tts";
      const response = await fetch(
        `${coquiUrl}?text=${encodeURIComponent(testText)}`,
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () => setAiStatus(ttsStatus, "Coqui TTS test completed!");
      audio.play();
      return;
    } catch (error) {
      setAiStatus(
        ttsStatus,
        `Coqui TTS test failed: ${error.message}. Is local server running?`,
        true,
      );
      return;
    }
  }

  // Check if using eSpeak TTS (local)
  if (ttsProvider === "espeak") {
    try {
      setAiStatus(ttsStatus, "Testing eSpeak TTS (local)...");
      const espeakUrl = settings?.espeakTtsUrl || "http://localhost:5003/speak";
      const response = await fetch(espeakUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: testText, voice: "en" }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () =>
        setAiStatus(ttsStatus, "eSpeak TTS test completed!");
      audio.play();
      return;
    } catch (error) {
      setAiStatus(
        ttsStatus,
        `eSpeak test failed: ${error.message}. Is local server running?`,
        true,
      );
      return;
    }
  }

  // Browser speech synthesis test (default fallback)
  try {
    if ("speechSynthesis" in window) {
      // Ensure voices are loaded
      let voices = speechSynthesis.getVoices();
      if (voices.length === 0) {
        await new Promise((resolve) => {
          speechSynthesis.addEventListener("voiceschanged", resolve, {
            once: true,
          });
          setTimeout(resolve, 1000);
        });
        voices = speechSynthesis.getVoices();
      }

      const utterance = new SpeechSynthesisUtterance(testText);

      // Try to find the selected voice, otherwise pick a good default
      const selectedVoiceName = document.getElementById("ttsVoice")?.value;
      let matchedVoice = null;
      if (selectedVoiceName && voices.length > 0) {
        matchedVoice = voices.find((v) => v.name === selectedVoiceName);
      }
      // If dropdown had non-browser voices, auto-select a good one
      if (!matchedVoice && voices.length > 0) {
        matchedVoice =
          voices.find(
            (v) => v.name.includes("Microsoft") && v.lang.startsWith("en"),
          ) ||
          voices.find(
            (v) => v.name.includes("Google") && v.lang.startsWith("en"),
          ) ||
          voices.find((v) => v.lang.startsWith("en")) ||
          voices[0];
      }
      if (matchedVoice) {
        utterance.voice = matchedVoice;
        console.log(
          `🔊 Testing voice: ${matchedVoice.name} (${matchedVoice.lang})`,
        );
      }

      utterance.onend = () => {
        setAiStatus(
          ttsStatus,
          `TTS test completed! Voice: ${utterance.voice?.name || "default"}`,
        );
      };

      utterance.onerror = (event) => {
        setAiStatus(ttsStatus, `TTS test failed: ${event.error}`, true);
      };

      speechSynthesis.speak(utterance);
      setAiStatus(
        ttsStatus,
        `Testing voice: ${utterance.voice?.name || "default"}...`,
      );
    } else {
      setAiStatus(
        ttsStatus,
        "Speech synthesis not supported in this browser.",
        true,
      );
    }
  } catch (error) {
    console.error("TTS Test Error:", error);
    setAiStatus(ttsStatus, "TTS test failed.", true);
  }
}

// Test OpenAI TTS API
async function testOpenAITTS(apiKey) {
  const selectedVoice = document.getElementById("ttsVoice")?.value || "alloy";
  const testText = "Hello, this is a test of the OpenAI text-to-speech.";

  try {
    setAiStatus(
      ttsStatus,
      `Testing OpenAI TTS with voice: ${selectedVoice}...`,
    );

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice: selectedVoice,
        input: testText,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI TTS error: ${response.status}`);
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);

    audio.onended = () => {
      setAiStatus(
        ttsStatus,
        `OpenAI TTS test completed! Voice: ${selectedVoice}`,
      );
      URL.revokeObjectURL(audioUrl);
    };

    audio.play();
    console.log(
      `%c🔊 OpenAI TTS test with voice: ${selectedVoice}`,
      "color: #22c55e;",
    );
  } catch (error) {
    console.error("OpenAI TTS Test Error:", error);
    setAiStatus(ttsStatus, `OpenAI TTS test failed: ${error.message}`, true);
  }
}

// ==========================================
// TTS Lab FUNCTIONS
// ==========================================

// --- Voice Recording Functions ---
async function handleStartRecording() {
  if (isRecording) return;

  try {
    setStatus(recordingStatus, "Requesting microphone access...");

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    mediaRecorder = new MediaRecorder(stream);
    recordedChunks = [];

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      currentAudioBlob = new Blob(recordedChunks, { type: "audio/webm" });
      const audioUrl = URL.createObjectURL(currentAudioBlob);

      if (recordedAudio) {
        recordedAudio.src = audioUrl;
        recordedAudio.classList.remove("hidden");
      }

      transcribeBtn?.classList.remove("hidden");
      saveToLibraryBtn?.classList.remove("hidden");
      setStatus(
        recordingStatus,
        "Recording complete! Click transcribe or save.",
      );
    };

    mediaRecorder.start();
    isRecording = true;

    startRecordingBtn?.classList.add("hidden");
    stopRecordingBtn?.classList.remove("hidden");
    setStatus(recordingStatus, "🔴 Recording... Click stop when finished");

    // Start live transcription if available
    startLiveTranscription();
  } catch (error) {
    console.error("Recording error:", error);
    setStatus(recordingStatus, "Error: Could not access microphone", true);
  }
}

async function handleStopRecording() {
  if (!isRecording || !mediaRecorder) return;

  mediaRecorder.stop();
  isRecording = false;

  // Stop all tracks to free up microphone
  mediaRecorder.stream.getTracks().forEach((track) => track.stop());

  startRecordingBtn?.classList.remove("hidden");
  stopRecordingBtn?.classList.add("hidden");

  // Stop live transcription
  stopLiveTranscription();
}

function startLiveTranscription() {
  if (
    !("webkitSpeechRecognition" in window) &&
    !("SpeechRecognition" in window)
  ) {
    console.log("Speech recognition not available");
    return;
  }

  // Only reset cumulative transcript if explicitly starting a new session
  // (not when continuing an existing session)
  if (!speechRecognition) {
    cumulativeTranscript = "";
  }

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  speechRecognition = new SpeechRecognition();

  speechRecognition.continuous = true;
  speechRecognition.interimResults = true;

  // Use selected language from dropdown
  const sttLangSelect = document.getElementById("sttLanguage");
  speechRecognition.lang = sttLangSelect?.value || "en-US";
  console.log(
    `%c🎤 STT Language: ${speechRecognition.lang}`,
    "color: #22c55e; font-weight: bold;",
  );

  speechRecognition.onresult = (event) => {
    let finalTranscript = "";
    let interimTranscript = "";

    // Process only new results from the current recognition session
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    // Add new final transcript to cumulative transcript
    if (finalTranscript) {
      cumulativeTranscript += finalTranscript;
    }

    if (transcriptionOutput) {
      // Display cumulative transcript + current interim results
      const fullText = cumulativeTranscript + interimTranscript;
      transcriptionOutput.innerHTML = escapeHtml(fullText).replace(
        /\n/g,
        "<br>",
      );

      if (cumulativeTranscript) {
        copyTranscriptionBtn?.classList.remove("hidden");
    document.getElementById("addTranscriptionToClipsBtn")?.classList.remove("hidden");
      }
    }
  };

  speechRecognition.start();
}

function stopLiveTranscription() {
  if (speechRecognition) {
    speechRecognition.stop();
    speechRecognition = null;
  }
}

async function handleTranscribe() {
  if (!currentAudioBlob) {
    setStatus(transcriptionStatus, "No audio to transcribe", true);
    return;
  }

  // Pipeline tracking for STT
  const pipeline = {
    attempts: [],
    log(provider, status, error = null) {
      const entry = { provider, status, error, time: new Date().toISOString() };
      this.attempts.push(entry);
      const icon =
        status === "success"
          ? "✅"
          : status === "skip"
            ? "⏭️"
            : status === "attempting"
              ? "🔄"
              : "❌";
      console.log(
        `${icon} STT Pipeline [${this.attempts.length}]: ${provider} → ${status}${error ? ` (${error})` : ""}`,
      );
    },
    summary() {
      console.log("🎤 ═══════════════════════════════════════");
      console.log("🎤 SPEECH-TO-TEXT PIPELINE SUMMARY");
      console.log("🎤 ═══════════════════════════════════════");
      this.attempts.forEach((a, i) => {
        const icon =
          a.status === "success" ? "✅" : a.status === "skip" ? "⏭️" : "❌";
        console.log(
          `🎤 ${i + 1}. ${icon} ${a.provider}: ${a.status}${a.error ? ` - ${a.error}` : ""}`,
        );
      });
      console.log("🎤 ═══════════════════════════════════════");
    },
  };

  setStatus(transcriptionStatus, "Transcribing audio...");

  try {
    // Load API settings to check STT provider
    const apiSettings = loadApiSettings();
    const useExternalStt =
      apiSettings?.externalSttApiRadio === true ||
      apiSettings?.activeSttProvider === "external";

    console.log("🎤 STT Settings:", {
      useExternalStt,
      provider: apiSettings?.externalSttApi,
      hasKey: !!apiSettings?.externalSttApiKey,
      model: apiSettings?.openaiSttModel,
    });

    // Secure Proxy mode — OpenAI Whisper via server proxy (no local key).
    const isProxyMode = getProviderMode(apiSettings) === "proxy";
    if (
      isProxyMode &&
      useExternalStt &&
      (apiSettings?.externalSttApi === "openai-whisper" ||
        apiSettings?.externalSttApi === "openai")
    ) {
      const model = apiSettings?.openaiSttModel || "whisper-1";
      pipeline.log("proxy: openai-whisper", "attempting");
      try {
        const transcribedText = await transcribeViaProxy(
          currentAudioBlob,
          model,
          apiSettings,
        );
        if (transcribedText) {
          pipeline.log("proxy: openai-whisper", "success");
          pipeline.summary();
          transcriptionOutput.textContent = transcribedText;
          copyTranscriptionBtn?.classList.remove("hidden");
    document.getElementById("addTranscriptionToClipsBtn")?.classList.remove("hidden");
          setStatus(
            transcriptionStatus,
            "Transcription completed via secure proxy!",
          );
          return;
        }
      } catch (proxyError) {
        pipeline.log("proxy: openai-whisper", "failed", proxyError.message);
        console.warn("Proxy STT failed, falling back:", proxyError);
      }
    }

    // Try External STT API first if configured
    if (
      useExternalStt &&
      apiSettings?.externalSttApi &&
      apiSettings?.externalSttApiKey
    ) {
      const sttProvider = apiSettings.externalSttApi;
      const rawKey = apiSettings.externalSttApiKey;
      const apiKey = decryptApiKey(rawKey);
      const model = apiSettings?.openaiSttModel || "whisper-1";

      pipeline.log(`external: ${sttProvider}`, "attempting");

      try {
        let transcribedText = "";

        if (sttProvider === "groq-whisper") {
          // Groq Whisper API (FREE!)
          transcribedText = await transcribeWithGroq(currentAudioBlob, apiKey);
        } else if (sttProvider === "openai-whisper") {
          // OpenAI Whisper API
          transcribedText = await transcribeWithOpenAI(
            currentAudioBlob,
            apiKey,
            model,
          );
        } else if (sttProvider === "deepgram") {
          // Deepgram API
          transcribedText = await transcribeWithDeepgram(
            currentAudioBlob,
            apiKey,
          );
        } else if (sttProvider === "assemblyai") {
          // AssemblyAI
          transcribedText = await transcribeWithAssemblyAI(
            currentAudioBlob,
            apiKey,
          );
        } else if (sttProvider === "elevenlabs-scribe") {
          // ElevenLabs Scribe
          transcribedText = await transcribeWithElevenLabs(
            currentAudioBlob,
            apiKey,
          );
        }

        if (transcribedText) {
          pipeline.log(`external: ${sttProvider}`, "success");
          pipeline.summary();

          transcriptionOutput.textContent = transcribedText;
          copyTranscriptionBtn?.classList.remove("hidden");
    document.getElementById("addTranscriptionToClipsBtn")?.classList.remove("hidden");
          setStatus(
            transcriptionStatus,
            `Transcription completed via ${sttProvider}!`,
          );
          return;
        }
      } catch (extError) {
        pipeline.log(`external: ${sttProvider}`, "failed", extError.message);
        console.warn("External STT failed, falling back to browser:", extError);
      }
    }

    // Fallback: Try Browser Web Speech API (live transcription result)
    pipeline.log("browser speechRecognition", "checking");
    if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      // For recorded audio, we'll use the live transcription result
      if (transcriptionOutput && transcriptionOutput.textContent.trim()) {
        pipeline.log(
          "browser speechRecognition",
          "success",
          "using live transcription",
        );
        pipeline.summary();
        setStatus(
          transcriptionStatus,
          "Transcription completed (from live recording)!",
        );
        copyTranscriptionBtn?.classList.remove("hidden");
    document.getElementById("addTranscriptionToClipsBtn")?.classList.remove("hidden");
        return;
      }
      pipeline.log(
        "browser speechRecognition",
        "skip",
        "no live transcription available",
      );
    } else {
      pipeline.log("browser speechRecognition", "skip", "not supported");
    }

    pipeline.summary();
    throw new Error(
      "No transcription method available. Configure STT in API Settings (🗝️ button) or use live transcription while recording.",
    );
  } catch (error) {
    console.error("Transcription error:", error);
    setStatus(
      transcriptionStatus,
      error.message || "Transcription failed. Try recording again.",
      true,
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// 🎤 EXTERNAL STT API IMPLEMENTATIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Transcribe audio using Groq Whisper API (FREE!)
 */
async function transcribeWithGroq(audioBlob, apiKey) {
  console.log("🎤 Transcribing with Groq Whisper (FREE)...");

  const formData = new FormData();
  formData.append("file", audioBlob, "audio.webm");
  formData.append("model", "whisper-large-v3");
  formData.append("response_format", "text");

  const response = await fetch(
    "https://api.groq.com/openai/v1/audio/transcriptions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    },
  );

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Groq API error ${response.status}: ${errorData}`);
  }

  return await response.text();
}

/**
 * Transcribe audio through the secure server proxy (/api/openai-stt).
 * Sends base64-encoded audio as JSON so no local key is needed in proxy mode.
 */
async function transcribeViaProxy(audioBlob, model, settings) {
  console.log(`🎤 Transcribing via secure proxy (model: ${model})...`);

  const proxyBase = String(settings?.proxyBaseUrl || "").trim();
  const proxyToken = String(settings?.smrtProxyToken || "").trim();
  const endpoint = proxyBase
    ? `${proxyBase.replace(/\/$/, "")}/api/openai-stt`
    : "/api/openai-stt";

  const audioBase64 = await blobToBase64(audioBlob);

  const headers = { "Content-Type": "application/json" };
  if (proxyToken) headers["x-smrt-token"] = proxyToken;

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      audioBase64,
      mimeType: audioBlob.type || "audio/webm",
      model: model || "whisper-1",
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      `STT proxy error ${response.status}: ${errorData.error || "Unknown error"}`,
    );
  }

  const result = await response.json();
  return result.text || "";
}

/**
 * Convert a Blob to a base64 string (no data: prefix).
 */
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || "");
      const comma = dataUrl.indexOf(",");
      resolve(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Transcribe audio using OpenAI Whisper API
 */
async function transcribeWithOpenAI(audioBlob, apiKey, model = "whisper-1") {
  console.log(`🎤 Transcribing with OpenAI Whisper (model: ${model})...`);
  const formData = new FormData();
  formData.append("file", audioBlob, "audio.webm");
  formData.append("model", model);

  const response = await fetch(
    "https://api.openai.com/v1/audio/transcriptions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    },
  );

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(
      `OpenAI API error ${response.status}: ${errorData.error?.message || "Unknown error"}`,
    );
  }

  const result = await response.json();
  return result.text;
}

/**
 * Transcribe audio using Deepgram API
 */
async function transcribeWithDeepgram(audioBlob, apiKey) {
  console.log("🎤 Transcribing with Deepgram...");

  const response = await fetch(
    "https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true",
    {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": audioBlob.type || "audio/webm",
      },
      body: audioBlob,
    },
  );

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Deepgram API error ${response.status}: ${errorData}`);
  }

  const result = await response.json();
  return result.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";
}

/**
 * Transcribe audio using AssemblyAI API
 */
async function transcribeWithAssemblyAI(audioBlob, apiKey) {
  console.log("🎤 Transcribing with AssemblyAI...");

  // First, upload the audio file
  const uploadResponse = await fetch("https://api.assemblyai.com/v2/upload", {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": audioBlob.type || "audio/webm",
    },
    body: audioBlob,
  });

  if (!uploadResponse.ok) {
    throw new Error(`AssemblyAI upload error ${uploadResponse.status}`);
  }

  const { upload_url } = await uploadResponse.json();

  // Start transcription
  const transcriptResponse = await fetch(
    "https://api.assemblyai.com/v2/transcript",
    {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ audio_url: upload_url }),
    },
  );

  if (!transcriptResponse.ok) {
    throw new Error(`AssemblyAI transcript error ${transcriptResponse.status}`);
  }

  const { id } = await transcriptResponse.json();

  // Poll for result
  let result;
  for (let i = 0; i < 60; i++) {
    // Max 60 seconds
    await new Promise((r) => setTimeout(r, 1000));

    const pollResponse = await fetch(
      `https://api.assemblyai.com/v2/transcript/${id}`,
      {
        headers: { Authorization: apiKey },
      },
    );

    result = await pollResponse.json();

    if (result.status === "completed") {
      return result.text;
    } else if (result.status === "error") {
      throw new Error(`AssemblyAI error: ${result.error}`);
    }
  }

  throw new Error("AssemblyAI transcription timed out");
}

/**
 * Transcribe audio using ElevenLabs Scribe API
 */
async function transcribeWithElevenLabs(audioBlob, apiKey) {
  console.log("🎤 Transcribing with ElevenLabs Scribe...");

  const formData = new FormData();
  formData.append("audio", audioBlob, "audio.webm");

  const response = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`ElevenLabs API error ${response.status}: ${errorData}`);
  }

  const result = await response.json();
  return result.text || result.transcription || "";
}

async function handleSaveToLibrary() {
  if (!currentAudioBlob) {
    setStatus(recordingStatus, "No audio to save", true);
    return;
  }
  try {
    const reader = new FileReader();
    reader.onload = (event) => {
      const saved = addClip({
        type: "audio",
        content: event.target.result,
        name: `Recording ${new Date().toLocaleString()}.webm`,
        mimeType: currentAudioBlob.type || "audio/webm",
        duration: recordedAudio?.duration || "Unknown",
      });
      setStatus(
        recordingStatus,
        saved ? "Audio saved to Clips!" : "Audio could not be saved",
        !saved,
      );
    };
    reader.onerror = () => {
      console.error("Audio conversion failed:", reader.error);
      setStatus(recordingStatus, "Failed to read audio", true);
    };
    reader.readAsDataURL(currentAudioBlob);
  } catch (error) {
    console.error("Save error:", error);
    setStatus(recordingStatus, "Failed to save audio", true);
  }
}

function handleCopyTranscription() {
  const text = transcriptionOutput?.textContent;
  if (text) {
    navigator.clipboard
      .writeText(text)
      .then(() => setStatus(transcriptionStatus, "Transcription copied!"))
      .catch(() => setStatus(transcriptionStatus, "Copy failed", true));
  }
}

function handleAddTranscriptionToClips() {
  const text = transcriptionOutput?.textContent?.trim();
  const saved = text
    ? addClip({ type: "text", content: text, name: "Transcription" })
    : null;
  setStatus(
    transcriptionStatus,
    saved ? "Transcription added to Clips!" : "No transcription to add",
    !saved,
  );
}

// --- Translation Functions ---

async function detectBrowserTranslationLanguage(text) {
  const Detector = globalThis.LanguageDetector;
  if (!Detector) {
    throw new Error("Browser language detection is unavailable");
  }

  const availability = await Detector.availability();
  if (availability === "unavailable") {
    throw new Error("Browser language detection is unavailable");
  }

  const detector = await Detector.create();
  try {
    const results = await detector.detect(text);
    const detected = results?.[0]?.detectedLanguage;
    if (!detected) throw new Error("Browser could not detect the language");
    return detected;
  } finally {
    detector.destroy?.();
  }
}

async function translateWithBrowserApi(
  text,
  sourceLang,
  targetLang,
  onProgress,
) {
  const BrowserTranslator = globalThis.Translator;
  if (!BrowserTranslator) {
    throw new Error("Browser Translator API is unavailable");
  }

  const resolvedSource =
    sourceLang === "auto"
      ? await detectBrowserTranslationLanguage(text)
      : sourceLang;
  if (resolvedSource === targetLang) {
    return { text, sourceLanguage: resolvedSource };
  }

  const options = {
    sourceLanguage: resolvedSource,
    targetLanguage: targetLang,
  };
  const availability = await BrowserTranslator.availability(options);
  if (availability === "unavailable") {
    throw new Error(
      "This browser does not support the selected language pair",
    );
  }

  const translator = await BrowserTranslator.create({
    ...options,
    monitor(monitor) {
      monitor.addEventListener("downloadprogress", (event) => {
        const percent = Math.round((event.loaded || 0) * 100);
        onProgress?.(
          percent > 0
            ? "Downloading local translation model… " + percent + "%"
            : "Preparing local translation model…",
        );
      });
    },
  });

  try {
    const translated = await translator.translate(text);
    return {
      text: String(translated || "").trim(),
      sourceLanguage: resolvedSource,
    };
  } finally {
    translator.destroy?.();
  }
}

async function handleTranslate() {
  const text = translationInput?.value.trim();
  const sourceLang = sourceLanguage?.value || "auto";
  const targetLang = targetLanguage?.value || "en";

  if (!text) {
    setStatus(translationStatus, "Please enter text to translate", true);
    return;
  }

  setStatus(translationStatus, "Trying local browser translation…");

  let translatedText = "";
  let providerLabel = "";
  let browserError = null;

  try {
    if (sourceLang !== "auto" && sourceLang === targetLang) {
      translatedText = text;
      providerLabel = "same language · local";
    } else {
      try {
        const browserResult = await translateWithBrowserApi(
          text,
          sourceLang,
          targetLang,
          (message) => setStatus(translationStatus, message),
        );
        translatedText = browserResult.text;
        providerLabel = "browser · on-device";
      } catch (error) {
        browserError = error;
        console.info(
          "Browser translation unavailable; using AI Text fallback:",
          error.message,
        );
      }
    }

    if (!translatedText) {
      setStatus(
        translationStatus,
        "Using configured AI Text provider/model…",
      );
      const sourceDescription =
        sourceLang === "auto"
          ? "the detected source language"
          : getLanguageName(sourceLang);
      const targetDescription = getLanguageName(targetLang);
      const result = await runConfiguredTextTask({
        prompt:
          "Translate the following text from " +
          sourceDescription +
          " to " +
          targetDescription +
          ". Preserve meaning, tone, names, formatting, and line breaks. " +
          "Return only the translation.\n\n" +
          text,
        systemPrompt:
          "You are a professional translator. Return only the accurate translation without commentary.",
        taskLabel: "STTTS Translation",
      });
      translatedText = result.text;
      providerLabel =
        result.provider + (result.model ? " · " + result.model : "");
    }

    if (!translatedText) throw new Error("Translation returned no text.");

    translationOutput.innerHTML = escapeHtml(translatedText).replace(
      /\n/g,
      "<br>",
    );
    copyTranslationBtn?.classList.remove("hidden");
    document
      .getElementById("addTranslationToClipsBtn")
      ?.classList.remove("hidden");
    document
      .getElementById("speakTranslationBtn")
      ?.classList.remove("hidden");
    setStatus(
      translationStatus,
      "Translation completed · " + providerLabel,
    );
  } catch (error) {
    console.error("Translation error:", error);
    const localDetail = browserError
      ? " Local browser translation was unavailable."
      : "";
    setStatus(
      translationStatus,
      "Translation failed: " + error.message + localDetail,
      true,
    );
  }
}

function handleCopyTranslation() {
  const text = translationOutput?.textContent;
  if (text) {
    navigator.clipboard
      .writeText(text)
      .then(() => setStatus(translationStatus, "Translation copied!"))
      .catch(() => setStatus(translationStatus, "Copy failed", true));
  }
}

function handleAddTranslationToClips() {
  const text = translationOutput?.textContent?.trim();
  const saved = text
    ? addClip({ type: "text", content: text, name: "Translation" })
    : null;
  setStatus(
    translationStatus,
    saved ? "Translation added to Clips!" : "No translation to add",
    !saved,
  );
}

// --- Text Processing Functions ---
async function handleTextProcessing(operation) {
  const text = textProcessingInput?.value.trim();
  if (!text) {
    setStatus(textProcessingStatus, "Please enter text to process", true);
    return;
  }

  setStatus(
    textProcessingStatus,
    `${operation.charAt(0).toUpperCase() + operation.slice(1)}ing text...`,
  );

  try {
    const rawApiSettings = loadApiSettings();
    let processedText = "";
    let usedProvider = "";

    // 🦙 Always try Ollama FIRST (it's free and local!)
    const ollamaModel = rawApiSettings?.ollamaModel || "llama3.1:8b";
    console.log(`🦙 Text Processing: Trying Ollama first (${ollamaModel})`);
    try {
      processedText = await processTssTextWithOllama(
        text,
        operation,
        ollamaModel,
      );
      usedProvider = "ollama";
      console.log("🦙 Ollama text processing succeeded!");
    } catch (ollamaError) {
      console.warn(
        "🦙 Ollama not available, trying configured providers...",
        ollamaError.message,
      );
    }

    // Fallback to OpenAI/other providers if Ollama failed
    if (!processedText) {
      const apiSettings = convertApiSettingsToLegacyFormat(rawApiSettings);
      if (apiSettings && (apiSettings.text || apiSettings.openai)) {
        const apiKey =
          apiSettings.text?.paidApiKey ||
          apiSettings.text?.freeApiKey ||
          apiSettings.openai?.apiKey;
        if (apiKey) {
          processedText = await processTssTextWithAI(text, operation, apiKey);
          usedProvider = "openai";
        }
      }
    }

    if (!processedText) {
      throw new Error(
        "No AI available. Make sure Ollama is running (ollama serve), or add an OpenAI key in API Settings.",
      );
    }

    textProcessingOutput.innerHTML = escapeHtml(processedText).replace(
      /\n/g,
      "<br>",
    );
    copyProcessedTextBtn?.classList.remove("hidden");
    document.getElementById("addProcessedTextToClipsBtn")?.classList.remove("hidden");
    document
      .getElementById("speakProcessedTextBtn")
      ?.classList.remove("hidden");
    setStatus(
      textProcessingStatus,
      `Text ${operation}d successfully! (${usedProvider})`,
    );
  } catch (error) {
    console.error("Text processing error:", error);
    setStatus(
      textProcessingStatus,
      error.message || `${operation} failed. Check API settings.`,
      true,
    );
  }
}

// 🦙 Process text with local Ollama (FREE!)
async function processTssTextWithOllama(
  text,
  operation,
  model = "llama3.1:8b",
) {
  console.log(`🦙 Processing text with Ollama (${model}): ${operation}`);

  const prompts = {
    improve:
      "Improve the following text by correcting grammar, enhancing clarity, and making it more professional. Only return the improved text:",
    summarize:
      "Summarize the following text in a concise and clear manner. Only return the summary:",
    expand:
      "Expand the following text by adding more detail, context, and elaboration. Only return the expanded text:",
    formalize:
      "Rewrite the following text in a formal, professional tone. Only return the formalized text:",
  };

  const response = await fetch("http://localhost:11434/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: model,
      prompt: `${prompts[operation]}\n\n${text}`,
      stream: false,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Ollama error: ${response.status}. Make sure Ollama is running (ollama serve)`,
    );
  }

  const data = await response.json();
  return data.response?.trim() || "";
}

async function processTssTextWithAI(text, operation, apiKey) {
  const prompts = {
    improve:
      "Improve the following text by correcting grammar, enhancing clarity, and making it more professional:",
    summarize: "Summarize the following text in a concise and clear manner:",
    expand:
      "Expand the following text by adding more detail, context, and elaboration:",
    formalize: "Rewrite the following text in a formal, professional tone:",
  };

  // Decrypt API key if encrypted
  const decryptedKey = decryptApiKey(apiKey);
  console.log("🔐 AI Text Processing: using decrypted key");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${decryptedKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: `${prompts[operation]}\n\n${text}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || `API error: ${response.status}`,
    );
  }

  const data = await response.json();
  return data.choices[0].message.content.trim();
}

function handleCopyProcessedText() {
  const text = textProcessingOutput?.textContent;
  if (text) {
    navigator.clipboard
      .writeText(text)
      .then(() => setStatus(textProcessingStatus, "Processed text copied!"))
      .catch(() => setStatus(textProcessingStatus, "Copy failed", true));
  }
}

function handleAddProcessedTextToClips() {
  const text = textProcessingOutput?.textContent?.trim();
  const saved = text
    ? addClip({ type: "text", content: text, name: "Processed text" })
    : null;
  setStatus(
    textProcessingStatus,
    saved ? "Processed text added to Clips!" : "No processed text to add",
    !saved,
  );
}

// --- Helper Functions ---
function setStatus(statusElement, message, isError = false) {
  if (statusElement) {
    statusElement.textContent = message;
    statusElement.classList.toggle("error", isError);
    setTimeout(() => {
      if (statusElement.textContent === message) {
        statusElement.textContent = "";
        statusElement.classList.remove("error");
      }
    }, 3000);
  }
}

// --- Helper Functions ---
function setAiLabLoadingState(
  outputElement,
  statusElement,
  actionButton,
  isLoading,
  statusText = "",
  isError = false,
) {
  if (isLoading) {
    statusElement.textContent = statusText || "Processing...";
    statusElement.classList.remove("error");
    actionButton?.classList.add("hidden");
    if (outputElement.id === "aiImageOutput") {
      outputElement.classList.add("loading");
      outputElement.dataset.status = "Generating...";
      outputElement.innerHTML = "";
    }
  } else {
    statusElement.textContent = statusText || "";
    statusElement.classList.toggle("error", isError);
    if (outputElement.id === "aiImageOutput") {
      outputElement.classList.remove("loading");
      if (!isError) delete outputElement.dataset.status;
    }
  }
}

function setAiStatus(statusElement, message, isError = false) {
  if (statusElement) {
    statusElement.textContent = message;
    statusElement.classList.toggle("error", isError);
    setTimeout(() => {
      if (statusElement.textContent === message) {
        statusElement.textContent = "";
        statusElement.classList.remove("error");
      }
    }, 3000);
  }
}

// ==========================================
// Missing TTS Lab Functions
// ==========================================

function clearTranscription() {
  // Clear the cumulative transcript
  cumulativeTranscript = "";

  // Clear the display
  const transcriptionOutput = document.getElementById("transcriptionOutput");
  if (transcriptionOutput) {
    transcriptionOutput.innerHTML = "";
  }

  // Hide copy button
  const copyTranscriptionBtn = document.getElementById("copyTranscriptionBtn");
  if (copyTranscriptionBtn) {
    copyTranscriptionBtn.classList.add("hidden");
  }

  console.log("Transcription cleared");
}

// --- Text Processing Helper Functions ---
function updateTextPreview(inputElement) {
  if (!inputElement) return;

  const text = inputElement.value || "";
  const lengthIndicator = document.getElementById("textProcessingLength");

  if (lengthIndicator) {
    lengthIndicator.textContent = `${text.length} chars`;
  }

  // Update preview if element exists
  const preview = document.getElementById("textProcessingPreview");
  if (preview) {
    const previewText =
      text.length > 100 ? text.substring(0, 100) + "..." : text;
    preview.textContent = previewText;
  }
}

function showTextPreview(inputElement) {
  const preview = document.getElementById("textProcessingPreview");
  if (preview && inputElement.value) {
    preview.style.display = "block";
  }
}

function hideTextPreview(inputElement) {
  const preview = document.getElementById("textProcessingPreview");
  if (preview) {
    preview.style.display = "none";
  }
}

// Make functions globally available for HTML onclick handlers
window.updateTextPreview = updateTextPreview;
window.showTextPreview = showTextPreview;
window.hideTextPreview = hideTextPreview;
window.importVoiceTranscription = importVoiceTranscription;

function importVoiceTranscription(targetType) {
  try {
    console.log("🎤 Import request for target:", targetType);

    // Get the transcription text from both the display and cumulative transcript
    const transcriptionOutput = document.getElementById("transcriptionOutput");
    const displayedText = transcriptionOutput?.textContent?.trim() || "";

    // Use cumulative transcript if available, fallback to displayed text
    const transcriptionText = cumulativeTranscript || displayedText;

    console.log(
      "📝 Transcription text found:",
      transcriptionText ? transcriptionText.substring(0, 100) + "..." : "NONE",
    );

    if (!transcriptionText) {
      console.warn("No transcription available to import");
      alert(
        "⚠️ No transcription available to import. Please record and transcribe audio first.",
      );
      return;
    }

    // Import to the specified target
    if (targetType === "tts") {
      // Import to Text-to-Speech input
      const ttsInput = document.getElementById("ttsInput");
      if (ttsInput) {
        ttsInput.value = transcriptionText;
        console.log("✅ Imported to TTS input");
        // Show success feedback
        const ttsStatus = document.getElementById("ttsStatus");
        if (ttsStatus) {
          ttsStatus.textContent = "✅ Transcription imported to TTS";
          ttsStatus.classList.remove("error");
          setTimeout(() => {
            if (ttsStatus.textContent.includes("imported to TTS")) {
              ttsStatus.textContent = "";
            }
          }, 2000);
        }
      } else {
        console.error("❌ TTS input element not found");
      }
    } else if (targetType === "translation") {
      // Import to Translation input
      const translationInput = document.getElementById("translationInput");
      if (translationInput) {
        translationInput.value = transcriptionText;
        console.log("✅ Imported to Translation input");
        // Show success feedback
        const translationStatus = document.getElementById("translationStatus");
        if (translationStatus) {
          translationStatus.textContent =
            "✅ Transcription imported to Translation";
          translationStatus.classList.remove("error");
          setTimeout(() => {
            if (
              translationStatus.textContent.includes("imported to Translation")
            ) {
              translationStatus.textContent = "";
            }
          }, 2000);
        }
      } else {
        console.error("❌ Translation input element not found");
      }
    } else if (targetType === "textprocessing") {
      // Import to AI Text Processing input
      const textProcessingInput = document.getElementById(
        "textProcessingInput",
      );
      if (textProcessingInput) {
        textProcessingInput.value = transcriptionText;
        console.log("✅ Imported to Text Processing input");
        // Update character counter if it exists
        if (typeof updateTextPreview === "function") {
          updateTextPreview(textProcessingInput);
        }
        // Show success feedback
        const textProcessingStatus = document.getElementById(
          "textProcessingStatus",
        );
        if (textProcessingStatus) {
          textProcessingStatus.textContent =
            "✅ Transcription imported to Text Processing";
          textProcessingStatus.classList.remove("error");
          setTimeout(() => {
            if (
              textProcessingStatus.textContent.includes(
                "imported to Text Processing",
              )
            ) {
              textProcessingStatus.textContent = "";
            }
          }, 2000);
        }
      } else {
        console.error("❌ Text Processing input element not found");
      }
    } else {
      console.warn("❌ Unknown target type:", targetType);
    }
  } catch (error) {
    console.error("Error importing voice transcription:", error);
  }
}

// Helper function to get language names for better translation prompts
function getLanguageName(langCode) {
  const languages = {
    auto: "auto-detect",
    en: "English",
    fr: "French",
    de: "German",
    nl: "Dutch",
    es: "Spanish",
    it: "Italian",
    pt: "Portuguese",
    ru: "Russian",
    ja: "Japanese",
    zh: "Chinese",
    ko: "Korean",
    ar: "Arabic",
    hi: "Hindi",
    th: "Thai",
    vi: "Vietnamese",
    pl: "Polish",
    tr: "Turkish",
    sv: "Swedish",
    no: "Norwegian",
    da: "Danish",
    fi: "Finnish",
    he: "Hebrew",
    cs: "Czech",
    hu: "Hungarian",
    ro: "Romanian",
    bg: "Bulgarian",
    hr: "Croatian",
    sk: "Slovak",
    sl: "Slovenian",
    et: "Estonian",
    lv: "Latvian",
    lt: "Lithuanian",
  };
  return languages[langCode] || langCode;
}

// @ts-nocheck
// ==========================================
// EMBEDDED SMART WIDGET POPUP FOR STANDALONE USE
// ==========================================

// Track open widgets to prevent duplicates
const openWidgets = new Map();

class EmbeddedWidgetPopup {
  constructor(options = {}) {
    this.title = options.title || "Widget";
    this.icon = options.icon || "📱";
    this.url = options.url || "";
    this.width = options.width || "480px"; // Wider for 2-column buttons
    this.height = options.height || "600px";
    this.minWidth = options.minWidth || 420; // Min width for 2-column
    this.minHeight = options.minHeight || 200;
    this.element = null;
    this.widgetId = "embedded-widget-" + Date.now();
    this.widgetKey = options.key || this.url; // Unique key to track this widget type
  }

  show() {
    // Check if this widget type is already open
    if (openWidgets.has(this.widgetKey)) {
      const existingWidget = openWidgets.get(this.widgetKey);
      if (
        existingWidget.element &&
        document.body.contains(existingWidget.element)
      ) {
        console.log(
          `⚠️ ${this.title} is already open, focusing existing widget`,
        );
        // Bring to front and flash to indicate
        existingWidget.element.style.zIndex = 50001;
        existingWidget.element.style.animation = "widgetFlash 0.3s ease";
        setTimeout(() => {
          existingWidget.element.style.animation = "";
          existingWidget.element.style.zIndex = 50000;
        }, 300);
        return existingWidget;
      } else {
        // Widget was closed but not cleaned up
        openWidgets.delete(this.widgetKey);
      }
    }

    // Register this widget IMMEDIATELY to block duplicates
    openWidgets.set(this.widgetKey, this);

    // Create widget container
    this.element = document.createElement("div");
    this.element.id = this.widgetId;
    this.element.style.cssText = `
                    position: fixed;
                    width: ${this.width};
                    height: ${this.height};
                    left: calc(50% - ${parseInt(this.width) / 2}px);
                    top: 50px;
                    background: rgba(0, 0, 0, 0.95);
                    backdrop-filter: blur(20px);
                    border: 1px solid rgba(255, 255, 255, 0.2);
                    border-radius: 8px;
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
                    z-index: 50000;
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                `;

    // Create header (fixed at top of popup, never scrolls)
    const header = document.createElement("div");
    header.style.cssText = `
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 8px 12px;
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.05));
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                    cursor: grab;
                    user-select: none;
                    flex-shrink: 0;
                `;
    header.innerHTML = `
                    <div style="display: flex; align-items: center; gap: 8px; color: #fff; font-size: 13px; font-weight: 600;">
                        <span>${this.icon}</span>
                        <span>${this.title}</span>
                    </div>
                    <button id="${this.widgetId}-close" style="
                        background: none;
                        border: none;
                        color: rgba(255, 255, 255, 0.8);
                        font-size: 18px;
                        cursor: pointer;
                        padding: 2px 8px;
                        border-radius: 4px;
                    ">×</button>
                `;

    // Create iframe content
    const content = document.createElement("div");
    content.style.cssText = "flex: 1; overflow: hidden;";
    content.innerHTML = `
                    <iframe src="${this.url}" style="width: 100%; height: 100%; border: none; background: white;"></iframe>
                `;

    // Create resize handle (bottom-right corner)
    const resizeHandle = document.createElement("div");
    resizeHandle.id = `${this.widgetId}-resize`;
    resizeHandle.style.cssText = `
                    position: absolute;
                    bottom: 0;
                    right: 0;
                    width: 20px;
                    height: 20px;
                    cursor: nwse-resize;
                    background: linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.3) 50%);
                    border-radius: 0 0 8px 0;
                    z-index: 10;
                `;
    resizeHandle.innerHTML = `
                    <svg viewBox="0 0 10 10" style="width: 10px; height: 10px; position: absolute; bottom: 3px; right: 3px; opacity: 0.6;">
                        <path d="M0 10 L10 0 M4 10 L10 4 M8 10 L10 8" stroke="white" stroke-width="1.5" fill="none"/>
                    </svg>
                `;

    this.element.appendChild(header);
    this.element.appendChild(content);
    this.element.appendChild(resizeHandle);
    document.body.appendChild(this.element);

    // Close button
    document.getElementById(`${this.widgetId}-close`).onclick = () =>
      this.close();

    // Make draggable
    this.makeDraggable(header);

    // Make resizable
    this.makeResizable(resizeHandle);

    return this;
  }

  makeDraggable(header) {
    let isDragging = false;
    let startX, startY, startLeft, startTop;

    header.onmousedown = (e) => {
      if (e.target.tagName === "BUTTON") return;
      isDragging = true;
      const rect = this.element.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;
      header.style.cursor = "grabbing";
    };

    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      const rect = this.element.getBoundingClientRect();
      let newLeft = startLeft + e.clientX - startX;
      let newTop = startTop + e.clientY - startY;

      // Keep at least 5% (50px min) of widget visible on screen
      const minVisible = Math.max(50, rect.width * 0.05);
      const minVisibleY = Math.max(30, rect.height * 0.05); // Keep header visible

      // Clamp horizontal: can't go more than (width - minVisible) off left, or past (viewport - minVisible) right
      const maxLeft = window.innerWidth - minVisible;
      const minLeft = -(rect.width - minVisible);
      newLeft = Math.max(minLeft, Math.min(maxLeft, newLeft));

      // Clamp vertical: keep header on screen (can't go above 0, can't go below viewport - header height)
      const maxTop = window.innerHeight - minVisibleY;
      newTop = Math.max(0, Math.min(maxTop, newTop));

      this.element.style.left = newLeft + "px";
      this.element.style.top = newTop + "px";
    });

    document.addEventListener("mouseup", () => {
      isDragging = false;
      header.style.cursor = "grab";
    });
  }

  makeResizable(handle) {
    let isResizing = false;
    let startX, startY, startWidth, startHeight;

    handle.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isResizing = true;
      const rect = this.element.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startWidth = rect.width;
      startHeight = rect.height;
      this.element.style.left = rect.left + "px";
      this.element.style.top = rect.top + "px";
      document.body.style.cursor = "nwse-resize";
      document.body.style.userSelect = "none";
    };

    const onMouseMove = (e) => {
      if (!isResizing) return;
      const newWidth = Math.max(this.minWidth, startWidth + e.clientX - startX);
      const newHeight = Math.max(
        this.minHeight,
        startHeight + e.clientY - startY,
      );
      this.element.style.width = newWidth + "px";
      this.element.style.height = newHeight + "px";
    };

    const onMouseUp = () => {
      if (isResizing) {
        isResizing = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  // Animated delta favicon with random stop and "I" addition (like api-settings.html)
  initAnimatedDelta(svgId, groupId) {
    const totalDuration = 4000; // 4 seconds per cycle
    const minFullRotations = 1; // At least 1 full 360° before stopping

    // Random stop point: 1 = after 1/3 (Green), 2 = after 2/3 (Yellow), 3 = after full (Cyan)
    const stopAfterCycles = Math.floor(Math.random() * 3) + 1;
    const stopPositions = [
      { rotation: 120, color: "#6efe00", name: "Green" }, // 1/3
      { rotation: 240, color: "#ffff00", name: "Yellow" }, // 2/3
      { rotation: 0, color: "#00ffff", name: "Cyan" }, // Full (back to 0)
    ];
    const finalPosition = stopPositions[stopAfterCycles - 1];

    // Calculate when to stop
    const stopTimes = [0.3333, 0.6666, 1.0];
    const stopTime =
      minFullRotations * totalDuration +
      stopTimes[stopAfterCycles - 1] * totalDuration;

    const frames = [
      { time: 0, rotation: 0, color: "#00ffff" },
      { time: 0.08, rotation: 0, color: "#00ffff" },
      { time: 0.2, rotation: 60, color: "#00ffff" },
      { time: 0.3333, rotation: 120, color: "#6efe00" },
      { time: 0.4133, rotation: 120, color: "#6efe00" },
      { time: 0.54, rotation: 180, color: "#6efe00" },
      { time: 0.6666, rotation: 240, color: "#ffff00" },
      { time: 0.7466, rotation: 240, color: "#ffff00" },
      { time: 0.87, rotation: 300, color: "#ffff00" },
      { time: 1.0, rotation: 360, color: "#00ffff" },
    ];

    const svg = document.getElementById(svgId);
    const group = document.getElementById(groupId);
    if (!svg || !group) return;

    let startTime = null;
    let stopped = false;

    const setDelta = (rotation, color) => {
      group.setAttribute("transform", `rotate(${rotation}, 12, 12)`);
      group.querySelector("polygon").setAttribute("stroke", color);
    };

    const setDeltaWithI = (rotation, color) => {
      // Add "I" text when stopped
      svg.innerHTML = `
                        <g transform="rotate(${rotation}, 12, 12)">
                            <polygon points="12,2 21,20 3,20" fill="none" stroke="${color}" stroke-width="2.5"/>
                        </g>
                        <text x="30" y="17" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="${color}">I</text>
                    `;
    };

    const interpolate = (elapsed) => {
      const cycleTime = elapsed % totalDuration;
      const progress = cycleTime / totalDuration;

      let prevFrame = frames[0];
      let nextFrame = frames[1];

      for (let i = 0; i < frames.length - 1; i++) {
        if (progress >= frames[i].time && progress < frames[i + 1].time) {
          prevFrame = frames[i];
          nextFrame = frames[i + 1];
          break;
        }
      }

      const segmentProgress =
        (progress - prevFrame.time) / (nextFrame.time - prevFrame.time);
      const rotation =
        prevFrame.rotation +
        (nextFrame.rotation - prevFrame.rotation) * segmentProgress;

      return { rotation: rotation % 360, color: prevFrame.color };
    };

    const animate = (currentTime) => {
      if (!startTime) startTime = currentTime;
      const elapsed = currentTime - startTime;

      // Check if we should stop
      if (elapsed >= stopTime && !stopped) {
        stopped = true;
        setDeltaWithI(finalPosition.rotation, finalPosition.color);
        console.log(
          `🔺 Widget delta stopped at ${finalPosition.name} (${finalPosition.rotation}°)`,
        );
        return;
      }

      if (!stopped) {
        const { rotation, color } = interpolate(elapsed);
        setDelta(rotation, color);
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }

  close() {
    if (this.element) {
      this.element.remove();
      this.element = null;
      // Remove from tracking
      openWidgets.delete(this.widgetKey);
    }
  }
}

// Direct API Settings opener function
// - Embedded in index shell: posts open-app message to parent
// - Standalone: navigates to api-settings.html?embed=false
function openApiSettings() {
  console.log("🗝️ Opening API Settings...");
  openClipboardApp("api");
}

// Open Cloudinary Manager - Same frame navigation (like API Settings)
function openCloudinaryManager() {
  console.log("☁️ Opening Cloudinary Manager...");
  SmartNav.navigateTo("cloudinary-manager.html");
}

// Open Llama Guide - Same frame navigation (like API Settings)
function openLlamaGuide() {
  console.log("🦙 Opening Llama Guide...");
  SmartNav.navigateTo("llama31-install-guide.html");
}

// Keyboard shortcut disabled - use 🗝️ button instead
// F12 conflicts with Chrome DevTools

// ==========================================
// DEBUG HELPER - Run in console: debugApiSettings()
// ==========================================
window.debugApiSettings = function () {
  console.log("🔍 ========== API SETTINGS DEBUG ==========");

  // Check all possible localStorage keys
  const keys = [
    "smdeltartApiSettings",
    "cadAiApiSettings",
    "smartApiSettings",
    "ai-api-settings",
  ];
  keys.forEach((key) => {
    const value = localStorage.getItem(key);
    if (value) {
      try {
        const parsed = JSON.parse(value);
        console.log(`\n📦 ${key}: settings object found`);
        console.log(`   Keys: ${Object.keys(parsed).length}`);

        // Check radio states
        console.log("   📻 Radio states:", {
          websimApiRadio: parsed.websimApiRadio,
          paidTextApiRadio: parsed.paidTextApiRadio,
          freeTextApiRadio: parsed.freeTextApiRadio,
        });

        // Check API values (with encryption status)
        const keyEncrypted = ApiKeyEncryption.isEncrypted(
          parsed.paidTextApiKey,
        );
        console.log("   🔑 Text API:", {
          paidTextApi: parsed.paidTextApi || "NOT SET",
          paidTextApiKey: parsed.paidTextApiKey
            ? `***SET (${parsed.paidTextApiKey.length} chars, ${keyEncrypted ? "🔐 ENCRYPTED" : "⚠️ PLAIN"})***`
            : "EMPTY",
          freeTextApi: parsed.freeTextApi || "NOT SET",
          freeTextApiKey: parsed.freeTextApiKey
            ? `***SET (${ApiKeyEncryption.isEncrypted(parsed.freeTextApiKey) ? "🔐 ENCRYPTED" : "⚠️ PLAIN"})***`
            : "EMPTY",
        });

        // Test decryption
        if (parsed.paidTextApiKey && keyEncrypted) {
          const decrypted = decryptApiKey(parsed.paidTextApiKey);
          console.log(
            "   🔓 Decryption test:",
            decrypted ? "✅ SUCCESS" : "❌ FAILED",
          );
        }
      } catch (e) {
        console.log(`❌ ${key}: Invalid JSON`);
      }
    } else {
      console.log(`⚪ ${key}: NOT FOUND`);
    }
  });

  console.log("\n🔄 Testing loadApiSettings()...");
  const loaded = loadApiSettings();
  console.log("   Result:", loaded ? "Settings loaded" : "NULL returned");

  if (loaded) {
    console.log("\n🔄 Testing convertApiSettingsToLegacyFormat()...");
    const legacy = convertApiSettingsToLegacyFormat(loaded);
    console.log("   Legacy format:", {
      textProvider: legacy?.text?.provider,
      textApi: legacy?.text?.paidApi || legacy?.text?.freeApi || "",
      hasTextKey: !!(legacy?.text?.paidApiKey || legacy?.text?.freeApiKey),
      imageProvider: legacy?.image?.provider,
      hasImageKey: !!(legacy?.image?.paidApiKey || legacy?.image?.freeApiKey),
    });
  }

  console.log(
    "\n🌐 Environment:",
    isWebSimEnvironment() ? "WebSim" : "Local/External",
  );
  console.log("==========================================");

  return {
    loaded,
    keys: keys.map((k) => ({ key: k, exists: !!localStorage.getItem(k) })),
  };
};

// Quick clear function
window.clearAllApiSettings = function () {
  if (confirm("Clear ALL API settings from localStorage?")) {
    localStorage.removeItem("smdeltartApiSettings");
    localStorage.removeItem("cadAiApiSettings");
    localStorage.removeItem("smartApiSettings");
    localStorage.removeItem("ai-api-settings");
    console.log(
      "✅ All API settings cleared! Reload the page and reconfigure.",
    );
  }
};

console.log(
  "💡 Debug helpers available: debugApiSettings(), clearAllApiSettings()",
);
