const TYPE_ICONS = Object.freeze({
  image: "IMG", audio: "AUD", video: "VID", text: "TXT", document: "DOC",
  icon: "ICO", emoji: "EMJ", model3d: "3D", package: "ZIP", other: "FILE",
});

const TYPE_PREVIEW_SVGS = Object.freeze({
  image: '<rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="9" cy="9" r="2.2" fill="currentColor" opacity="0.9"/><path d="M5 17l4.2-4.5 3.3 3.3L15 13l4 4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  audio: '<path d="M6 15V9.2A1.2 1.2 0 0 1 7.2 8h3.3l5.5-2.5v11l-5.5-2.5H7.2A1.2 1.2 0 0 1 6 14.8V15Zm0 0c0 1.7 1.3 3 3 3s3-1.3 3-3" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  video: '<rect x="3" y="5" width="15" height="14" rx="3" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M18 10l3-2v8l-3-2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 9.5l4 2.5-4 2.5v-5Z" fill="currentColor" stroke="currentColor" stroke-width="0.5"/>',
  text: '<path d="M7 6.5h10M7 10.5h10M7 14.5h7" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect x="4" y="3.5" width="16" height="17" rx="2.5" stroke="currentColor" stroke-width="1.4" fill="none"/>',
  document: '<path d="M8 4.5h7l4 4v11.5H8z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M15 4.5v4h4M10.5 12.5h6.5M10.5 15.5h6.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
  icon: '<path d="M12 2.8l2.4 5.1 5.6.8-4 3.9 1 5.5L12 0?" stroke="currentColor" stroke-width="1.4" fill="none" opacity="0.85"/>',
  emoji: '<circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="1.5" fill="none"/><circle cx="9.5" cy="10.2" r="1" fill="currentColor"/><circle cx="14.5" cy="10.2" r="1" fill="currentColor"/><path d="M9.3 14.5c1.1 1.2 4.2 1.2 5.4 0" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
  model3d: '<path d="M12 3 4.5 7.5l7.5 4.5 7.5-4.5L12 3Zm-7.5 7.5 7.5 4.5 7.5-4.5M12 15v5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  package: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7Z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M12 4v16M4 8.5l8 4.5 8-4.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  other: '<path d="M8 4.5h6l4 4v11H8z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M14 4.5v4h4" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 12.5h4M10.5 15.5h5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
});

const ACTION_ICONS = Object.freeze({
  details: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  open: '<path d="M14 5h5v5M10 14l9-9M19 13v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  "save-local": '<path d="M6 4.5h9l3 3v12H6z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M9 4.5v5h6v-5M9 16.5h6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M12 13.5v-5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  preview: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0-7.5v3M4.5 19.5l15-15" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  rename: '<path d="M4 20h4l10.5-10.5-4-4L4 16v4Z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M13.5 5.5l4 4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  duplicate: '<rect x="9" y="9" width="10" height="10" rx="2" stroke="currentColor" stroke-width="1.7" fill="none"/><rect x="5" y="5" width="10" height="10" rx="2" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  move: '<path d="M8 7h8M8 12h8M8 17h8M5 7l-2 2 2 2M19 12l2 2-2 2M5 12l-2-2 2-2M19 17l2-2-2-2" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  "add-link": '<path d="M10 13a4 4 0 0 1 5.66-5.66l1.42 1.42M14 11a4 4 0 0 1-5.66 5.66l-1.42-1.42M8 16l8-8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  delete: '<path d="M4 7h16M8 7V5h8v2M6 7l1 11h10l1-11" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
});

const ACTION_CLASS_MAP = Object.freeze({
  details: "action-details",
  open: "action-open",
  "save-local": "action-save",
  preview: "action-preview",
  rename: "action-rename",
  duplicate: "action-duplicate",
  move: "action-move",
  "add-link": "action-link",
  delete: "action-delete",
});

function setNodeAttribute(node, name, value) {
  if (!node) return;
  if (typeof node.setAttribute === "function") {
    node.setAttribute(name, String(value));
    return;
  }
  if (name === "class" || name === "className") {
    node.className = String(value);
    return;
  }
  if (name === "id") {
    node.id = String(value);
    return;
  }
  if (!node.attributes) node.attributes = {};
  node.attributes[name] = String(value);
}

function addClasses(node, ...classNames) {
  if (!node) return;
  const currentClass =
    typeof node.getAttribute === "function"
      ? node.getAttribute("class") || ""
      : node.className || "";
  const classes = String(currentClass).split(/\s+/).filter(Boolean);
  const merge = [...classes, ...classNames.filter(Boolean)];
  const next = [...new Set(merge)].join(" ");
  setNodeAttribute(node, "class", next);
  if (!node.classList) {
    node.classList = {
      add: (...names) => addClasses(node, ...names),
      remove: (...names) => {
        const current = new Set(String(node.className || "").split(/\s+/).filter(Boolean));
        names.forEach((name) => current.delete(name));
        node.className = [...current].join(" ");
      },
      contains: (name) => String(node.className || "").split(/\s+/).includes(name),
      toggle: (name, force) => {
        const current = new Set(String(node.className || "").split(/\s+/).filter(Boolean));
        const has = current.has(name);
        if (force === undefined) {
          if (has) current.delete(name);
          else current.add(name);
        } else if (force) current.add(name);
        else current.delete(name);
        node.className = [...current].join(" ");
        return force === undefined ? !has : force;
      },
    };
  }
}

function buildSvgElement(markup) {
  const svg = typeof document.createElementNS === "function"
    ? document.createElementNS("http://www.w3.org/2000/svg", "svg")
    : document.createElement("svg");
  setNodeAttribute(svg, "viewBox", "0 0 24 24");
  setNodeAttribute(svg, "aria-hidden", "true");
  setNodeAttribute(svg, "focusable", "false");
  svg.innerHTML = markup;
  return svg;
}

function typePreviewSvg(item) {
  const typeKey = item.type && TYPE_PREVIEW_SVGS[item.type] ? item.type : "other";
  const svg = buildSvgElement(TYPE_PREVIEW_SVGS[typeKey]);
  addClasses(svg, "library-type-preview-svg");
  setNodeAttribute(svg, "role", "img");
  setNodeAttribute(svg, "aria-label", `${item.name || item.type || "Library"} preview`);
  return svg;
}

function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (!bytes) return "Size unknown";
  const units = ["B", "KB", "MB", "GB"];
  let amount = bytes;
  let index = 0;
  while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index += 1; }
  return `${amount >= 10 || index === 0 ? Math.round(amount) : amount.toFixed(1)} ${units[index]}`;
}

function mediaSummary(item) {
  if (item.width && item.height) return `${item.width} × ${item.height}`;
  if (Number.isFinite(item.duration)) return `${Math.round(item.duration)} s`;
  if (item.type === "package" && item.metadata?.itemCount) return `${item.metadata.itemCount} items`;
  return "";
}

export function createLibraryMediaElement(item, sourceUrl = "") {
  if (item.type === "video") {
    const video = document.createElement("video");
    video.controls = true;
    video.preload = "none";
    if (item.preview?.directUri) video.poster = item.preview.directUri;
    if (sourceUrl) video.src = sourceUrl;
    return video;
  }
  if (item.type === "audio") {
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "none";
    if (sourceUrl) audio.src = sourceUrl;
    return audio;
  }
  if (item.type === "image" || item.type === "icon" || item.type === "emoji") {
    const image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.alt = item.name;
    if (sourceUrl) image.src = sourceUrl;
    return image;
  }
  return null;
}

export class SmartLibraryGrid {
  constructor(container, { loadPreview, onAction, onToggleSelect, selectedIds = new Set() } = {}) {
    this.container = container;
    this.loadPreview = loadPreview;
    this.onAction = onAction;
    this.onToggleSelect = onToggleSelect;
    this.selectedIds = new Set(selectedIds || []);
    this.objectUrls = new Set();
    this.observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          this.observer.unobserve(entry.target);
          void this.hydratePreview(entry.target);
        }), { rootMargin: "120px" })
      : null;
  }

  release() {
    this.observer?.disconnect();
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
  }

  async hydratePreview(node) {
    if (node.dataset.loaded === "true") return;
    node.dataset.loaded = "true";
    const item = node._libraryItem;
    try {
      const preview = await this.loadPreview?.(item);
      if (!preview) return;
      const url = preview instanceof Blob ? URL.createObjectURL(preview) : String(preview);
      if (preview instanceof Blob) this.objectUrls.add(url);
      const image = document.createElement("img");
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = `${item.name} preview`;
      image.src = url;
      image.addEventListener("error", () => image.remove(), { once: true });
      node.querySelector("img")?.remove();
      node.querySelector(".library-type-preview-svg")?.remove();
      node.insertBefore(image, node.firstChild || null);
    } catch {
      node.dataset.previewFailed = "true";
    }
  }

  createCard(item) {
    const selected = this.selectedIds.has(item.id);
    const card = document.createElement("article");
    card.className = `library-catalog-card${selected ? " selected" : ""}`;
    card.dataset.type = item.type;
    card.dataset.itemId = item.id;

    const header = document.createElement("div");
    header.className = "library-catalog-card-header";
    const typeBadge = document.createElement("span");
    typeBadge.className = "library-card-type-badge";
    typeBadge.textContent = TYPE_ICONS[item.type] || TYPE_ICONS.other;
    const selectToggle = document.createElement("button");
    selectToggle.type = "button";
    selectToggle.className = `library-catalog-select${selected ? " selected" : ""}`;
    selectToggle.textContent = selected ? "✓" : "";
    selectToggle.title = selected ? "Clear selection" : "Select item";
    setNodeAttribute(selectToggle, "aria-label", selected ? `Clear selection for ${item.name}` : `Select ${item.name}`);
    selectToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      this.onToggleSelect?.(item.id);
    });
    header.append(typeBadge, selectToggle);

    const preview = document.createElement("div");
    preview.className = "library-catalog-preview";
    preview._libraryItem = item;
    preview.appendChild(typePreviewSvg(item));

    const actionWrap = document.createElement("div");
    actionWrap.className = "library-preview-actions";
    const handleButton = document.createElement("button");
    handleButton.type = "button";
    handleButton.className = "library-preview-toggle";
    handleButton.title = "More actions";
    setNodeAttribute(handleButton, "aria-label", `More actions for ${item.name}`);
    const menu = document.createElement("div");
    menu.className = "library-preview-actions-menu";
    const choices = [
      ...(item.assetId ? [["open", "Open"]] : []),
      ...(["bundled", "remote"].includes(item.source?.kind) && item.availability !== "Both" ? [["save-local", "Save locally"]] : []),
      ...(!item.preview && ["image", "video"].includes(item.type) ? [["preview", "Generate preview"]] : []),
      ["rename", "Rename"],
      ["duplicate", "Duplicate"],
      ["move", "Move"],
      ["add-link", "Add link"],
      ["delete", "Delete"],
    ];
    choices.forEach(([action, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.action = action;
      addClasses(button, "library-card-action", ACTION_CLASS_MAP[action] || "action-generic");
      button.title = label;
      setNodeAttribute(button, "aria-label", label);
      const icon = buildSvgElement(ACTION_ICONS[action] || ACTION_ICONS.details);
      button.appendChild(icon);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        this.onAction?.(action, item, card);
      });
      menu.appendChild(button);
    });
    actionWrap.append(handleButton, menu);
    preview.appendChild(actionWrap);
    if (item.preview) this.observer ? this.observer.observe(preview) : void this.hydratePreview(preview);

    const body = document.createElement("div");
    body.className = "library-catalog-card-body";
    const name = document.createElement("strong");
    name.textContent = item.name;
    name.title = item.name;
    const metadata = document.createElement("span");
    metadata.textContent = [item.type, mediaSummary(item), formatBytes(item.byteSize)].filter(Boolean).join(" · ");
    const badge = document.createElement("span");
    badge.className = `library-availability ${String(item.availability || "Missing").toLowerCase().replace(/\s+/g, "-")}`;
    badge.textContent = item.availability || "Missing";
    body.append(name, metadata, badge);

    card.append(header, preview, body);
    return card;
  }

  render(items = []) {
    this.release();
    this.container.replaceChildren(...items.map((item) => this.createCard(item)));
  }
}
